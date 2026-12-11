/// <reference types="@webgpu/types" />
import type { Profile } from "@gpufit/core";
type ExtendedNavigator = Navigator & {
  gpu?: GPU;
  deviceMemory?: number;
  userAgentData?: { platform?: string };
  connection?: {
    effectiveType?: string;
    downlink?: number;
    saveData?: boolean;
  };
};
function browserName(ua: string): string {
  const match = ua.match(/(Firefox|Edg|Chrome|Chromium|Safari)\/(\d+)/);
  return match ? `${match[1]} ${match[2]}` : "Unknown browser";
}
function osName(nav: ExtendedNavigator, ua: string): string | null {
  const p = nav.userAgentData?.platform;
  if (p) return p;
  for (const [re, name] of [
    [/Windows NT/i, "Windows"],
    [/Mac OS X/i, "macOS"],
    [/Android/i, "Android"],
    [/iPhone|iPad|iPod/i, "iOS"],
    [/Linux/i, "Linux"],
  ] as const)
    if (re.test(ua)) return name;
  return null;
}
const LIMITS = [
  "maxBufferSize",
  "maxStorageBufferBindingSize",
  "maxUniformBufferBindingSize",
  "maxBindGroups",
  "maxStorageBuffersPerShaderStage",
  "maxComputeWorkgroupStorageSize",
  "maxComputeInvocationsPerWorkgroup",
  "maxComputeWorkgroupSizeX",
  "maxComputeWorkgroupSizeY",
  "maxComputeWorkgroupSizeZ",
  "maxComputeWorkgroupsPerDimension",
  "maxTextureDimension1D",
  "maxTextureDimension2D",
  "maxTextureDimension3D",
  "maxTextureArrayLayers",
  "minStorageBufferOffsetAlignment",
  "minUniformBufferOffsetAlignment",
];
export async function probeBrowser(): Promise<Profile> {
  const nav = navigator as ExtendedNavigator;
  const wasm = typeof WebAssembly === "object";
  const simd = await detectSimd();
  const sab = typeof SharedArrayBuffer !== "undefined";
  const isolated = globalThis.crossOriginIsolated === true;
  const workers = typeof Worker !== "undefined";
  let storageQuotaBytes: number | null = null,
    storageUsageBytes: number | null = null;
  try {
    const estimate = await navigator.storage?.estimate();
    storageQuotaBytes = estimate?.quota ?? null;
    storageUsageBytes = estimate?.usage ?? null;
  } catch {
    /* Storage estimates may be unavailable or privacy restricted. */
  }
  const connection = nav.connection;
  const network = connection
    ? {
        effectiveType: connection.effectiveType ?? null,
        downlinkMbps: connection.downlink ?? null,
        saveData: connection.saveData ?? false,
      }
    : null;
  let adapter: GPUAdapter | undefined,
    device: GPUDevice | undefined,
    compute = false,
    vendor: string | null = null,
    deviceName: string | null = null,
    fallbackAdapter: boolean | null = null,
    deviceCreationError: string | null = null;
  let limits: Record<string, number> = {},
    adapterFeatures: string[] = [];
  const webgpuApi = !!nav.gpu;
  if (nav.gpu) {
    try {
      const candidate = await nav.gpu.requestAdapter();
      if (candidate) {
        adapter = candidate;
        limits = Object.fromEntries(
          LIMITS.map((k) => [
            k,
            Number(
              (candidate.limits as unknown as Record<string, number>)[k] ?? 0,
            ),
          ]),
        );
        adapterFeatures = [...candidate.features];
        try {
          fallbackAdapter =
            (candidate as GPUAdapter & { isFallbackAdapter?: boolean })
              .isFallbackAdapter ?? null;
        } catch {
          /* Older WebGPU implementations omit this field. */
        }
        try {
          const info = candidate.info;
          vendor = info.vendor || null;
          deviceName = info.description || info.device || null;
        } catch {
          /* Adapter identity can be redacted. */
        }
        try {
          device = await candidate.requestDevice();
          compute = await validateCompute(device);
          device.lost.then(() => {
            compute = false;
          });
        } catch (error) {
          deviceCreationError =
            error instanceof Error ? error.message : String(error);
        }
      }
    } catch (error) {
      deviceCreationError =
        error instanceof Error ? error.message : String(error);
    }
  }
  const threads = sab && isolated && workers;
  const classification = deviceName
    ? "GPU detected; class unknown"
    : adapter
      ? "GPU available; identity redacted"
      : "CPU-only or unavailable";
  return {
    webgpuApi,
    adapter: !!adapter,
    device: !!device,
    compute,
    wasm,
    simd,
    threads,
    sharedArrayBuffer: sab,
    cpuCores: navigator.hardwareConcurrency || null,
    deviceMemoryGiB: nav.deviceMemory ?? null,
    secureContext: isSecureContext,
    browser: browserName(navigator.userAgent),
    vendor,
    deviceName,
    limits,
    classification,
    os: osName(nav, navigator.userAgent),
    workers,
    crossOriginIsolated: isolated,
    storageQuotaBytes,
    storageUsageBytes,
    network,
    adapterFeatures,
    fallbackAdapter,
    deviceCreationError,
  };
}
async function validateCompute(d: GPUDevice): Promise<boolean> {
  const resources: GPUBuffer[] = [];
  try {
    const shader = d.createShaderModule({
      code: `@group(0) @binding(0) var<storage, read_write> x: array<u32>; @compute @workgroup_size(1) fn main() { x[0] = 40u + 2u; }`,
    });
    const input = d.createBuffer({
      size: 4,
      usage:
        GPUBufferUsage.STORAGE |
        GPUBufferUsage.COPY_SRC |
        GPUBufferUsage.COPY_DST,
    });
    const output = d.createBuffer({
      size: 4,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    resources.push(input, output);
    const encoder = d.createCommandEncoder();
    const pass = encoder.beginComputePass();
    const pipeline = d.createComputePipeline({
      layout: "auto",
      compute: { module: shader, entryPoint: "main" },
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(
      0,
      d.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: input } }],
      }),
    );
    pass.dispatchWorkgroups(1);
    pass.end();
    encoder.copyBufferToBuffer(input, 0, output, 0, 4);
    d.queue.submit([encoder.finish()]);
    await output.mapAsync(GPUMapMode.READ);
    const valid = new Uint32Array(output.getMappedRange())[0] === 42;
    output.unmap();
    return valid;
  } catch {
    return false;
  } finally {
    for (const resource of resources) resource.destroy();
  }
}
async function detectSimd(): Promise<boolean> {
  try {
    const bytes = Uint8Array.from([
      0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 10, 9, 1, 7,
      0, 65, 0, 253, 15, 26, 11,
    ]);
    return WebAssembly.validate(bytes);
  } catch {
    return false;
  }
}
