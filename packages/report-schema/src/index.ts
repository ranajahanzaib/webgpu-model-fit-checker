import { z } from "zod";
const profile = z.object({
  webgpuApi: z.boolean(),
  adapter: z.boolean(),
  device: z.boolean(),
  compute: z.boolean(),
  wasm: z.boolean(),
  simd: z.boolean(),
  threads: z.boolean(),
  sharedArrayBuffer: z.boolean(),
  cpuCores: z.number().nullable(),
  deviceMemoryGiB: z.number().nullable(),
  secureContext: z.boolean(),
  browser: z.string(),
  vendor: z.string().nullable(),
  deviceName: z.string().nullable(),
  limits: z.record(z.string(), z.number()),
  classification: z.string(),
});
const model = z.object({
  id: z.string(),
  name: z.string(),
  publisher: z.string(),
  family: z.string(),
  parameters: z.number().nullable(),
  effectiveParameters: z.number().nullable(),
  contextLength: z.number().nullable(),
  license: z.string().nullable(),
  artifactRepository: z.string(),
  artifactBytes: z.number().nullable(),
  quantization: z.string().nullable(),
  tasks: z.array(z.string()),
  verified: z.boolean(),
  source: z.string().url(),
  licenseSource: z.string().url().nullable().optional(),
  variants: z.array(
    z.object({
      id: z.string(),
      file: z.string(),
      quantization: z.string(),
      sizeBytes: z.number().positive().nullable(),
      revision: z.string().nullable(),
      artifactMetadataVerified: z.boolean(),
      runtimeVerified: z.boolean(),
      source: z.string().url(),
    }),
  ),
});
const benchmark = z
  .object({
    gpu: z
      .object({
        p50Ms: z.number().nonnegative(),
        p90Ms: z.number().nonnegative(),
        iterations: z.number().int().positive(),
        operation: z.string(),
        timing: z.string(),
      })
      .nullable(),
    wasm: z.object({
      p50Ms: z.number().nonnegative(),
      p90Ms: z.number().nonnegative(),
      iterations: z.number().int().positive(),
      operation: z.string(),
    }),
  })
  .nullable();
export const reportSchema = z.object({
  schemaVersion: z.literal(1),
  createdAt: z.string().datetime(),
  profile: profile.nullable(),
  model,
  benchmark,
  workload: z.object({
    context: z.number().int().positive(),
    bits: z.union([z.literal(4), z.literal(8), z.literal(16)]),
    knownGpuMemoryGiB: z.number().positive().nullable(),
  }),
  estimatedWeightBytes: z.number().nonnegative().nullable(),
  verdict: z.enum([
    "SHIP WEBGPU",
    "SHIP WASM-ONLY",
    "SHIP WITH SERVER FALLBACK",
    "DO NOT SHIP CLIENT-SIDE",
    "INSUFFICIENT EVIDENCE",
  ]),
  reasons: z.array(z.string()).min(1),
});
export type GPUFitReport = z.infer<typeof reportSchema>;
export function parseReport(text: string): GPUFitReport {
  if (new TextEncoder().encode(text).byteLength > 1_000_000)
    throw new Error("Report exceeds the 1 MB import limit.");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("Report is not valid JSON.");
  }
  return reportSchema.parse(raw);
}
export function reportToMarkdown(r: GPUFitReport): string {
  const e = (s: string) => s.replace(/[\r\n]+/g, " ").trim();
  const memory =
    r.estimatedWeightBytes == null
      ? "Unknown"
      : `${(r.estimatedWeightBytes / 1024 ** 3).toFixed(2)} GiB (weight-only lower bound)`;
  return `# GPUFit deployment report\n\n- Created: ${r.createdAt}\n- Verdict: **${r.verdict}**\n- Model: ${e(r.model.name)} (${e(r.model.id)})\n- Workload assumption: ${r.workload.context.toLocaleString()} context tokens, ${r.workload.bits}-bit assumed weights\n- Estimated weights: ${memory}\n- Artifact: ${(() => {
    const v =
      r.workload.bits === 4
        ? r.model.variants.find(
            (x) => x.quantization === "q4f16" && x.artifactMetadataVerified,
          )
        : undefined;
    return v
      ? `${v.file} · ${v.sizeBytes?.toLocaleString()} bytes · revision ${v.revision}`
      : r.model.artifactBytes == null
        ? "Unknown"
        : `${r.model.artifactBytes.toLocaleString()} bytes`;
  })()}\n- Browser: ${r.profile ? e(r.profile.browser) : "Unknown"}\n- WebGPU compute validated: ${r.profile?.compute ? "Yes" : "No"}\n- Local benchmark: ${r.benchmark ? `WebGPU p50 ${r.benchmark.gpu?.p50Ms ?? "not available"} ms; WebAssembly p50 ${r.benchmark.wasm.p50Ms} ms` : "Not run"}\n\n## Reasons\n\n${r.reasons.map((x) => `- ${e(x)}`).join("\n")}\n\n## Evidence limits\n\nAdapter limits do not represent available GPU memory. The browser memory hint is not VRAM. Weight estimates exclude runtime, activations and KV cache. Microbenchmarks do not predict model tokens per second.\n`;
}
