export interface MicrobenchmarkResult {
  gpu: {
    p50Ms: number;
    p90Ms: number;
    iterations: number;
    operation: string;
    timing: string;
  } | null;
  wasm: { p50Ms: number; p90Ms: number; iterations: number; operation: string };
}
export type BenchmarkStage = (name: string) => void;
const SIZE = 65_536,
  WARMUP = 3,
  RUNS = 20,
  TIMEOUT_MS = 4_000;
function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
}
function check(signal: AbortSignal) {
  if (signal.aborted)
    throw new DOMException("Benchmark cancelled", "AbortError");
}
async function timeout<T>(
  promise: Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(id);
      signal.removeEventListener("abort", abort);
    };
    const id = setTimeout(() => {
      cleanup();
      reject(
        new Error("Benchmark timed out while waiting for the device queue."),
      );
    }, TIMEOUT_MS);
    const abort = () => {
      cleanup();
      reject(new DOMException("Benchmark cancelled", "AbortError"));
    };
    signal.addEventListener("abort", abort, { once: true });
    promise.then(
      (value) => {
        cleanup();
        resolve(value);
      },
      (error) => {
        cleanup();
        reject(error);
      },
    );
  });
}
async function gpuBenchmark(
  signal: AbortSignal,
  stage: BenchmarkStage,
): Promise<MicrobenchmarkResult["gpu"]> {
  stage("WebGPU dispatch and FP32 vector update");
  const gpu = (navigator as Navigator & { gpu?: GPU }).gpu;
  if (!gpu) return null;
  let device: GPUDevice | undefined;
  let input: GPUBuffer | undefined;
  let readback: GPUBuffer | undefined;
  try {
    check(signal);
    const adapter = await gpu.requestAdapter();
    if (!adapter) return null;
    device = await adapter.requestDevice();
    const shader = device.createShaderModule({
      code: `@group(0) @binding(0) var<storage, read_write> values: array<f32>; @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3<u32>) { let i=id.x; values[i]=values[i]*1.0001+0.0001; }`,
    });
    const pipeline = device.createComputePipeline({
      layout: "auto",
      compute: { module: shader, entryPoint: "main" },
    });
    input = device.createBuffer({
      size: SIZE * 4,
      usage:
        GPUBufferUsage.STORAGE |
        GPUBufferUsage.COPY_SRC |
        GPUBufferUsage.COPY_DST,
    });
    readback = device.createBuffer({
      size: SIZE * 4,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(input, 0, new Float32Array(SIZE).fill(0.5));
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: input } }],
    });
    const dispatch = () => {
      const encoder = device!.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(SIZE / 64);
      pass.end();
      device!.queue.submit([encoder.finish()]);
    };
    for (let i = 0; i < WARMUP; i++) {
      check(signal);
      dispatch();
      await timeout(device.queue.onSubmittedWorkDone(), signal);
    }
    const samples: number[] = [];
    for (let i = 0; i < RUNS; i++) {
      check(signal);
      const start = performance.now();
      dispatch();
      await timeout(device.queue.onSubmittedWorkDone(), signal);
      samples.push(performance.now() - start);
      stage(`WebGPU sample ${i + 1}/${RUNS}`);
    }
    const encoder = device.createCommandEncoder();
    encoder.copyBufferToBuffer(input, 0, readback, 0, SIZE * 4);
    device.queue.submit([encoder.finish()]);
    await timeout(readback.mapAsync(GPUMapMode.READ), signal);
    const values = new Float32Array(readback.getMappedRange());
    const valid =
      values[0] > 0.5 &&
      values[0] < 0.51 &&
      values[SIZE - 1] > 0.5 &&
      values[SIZE - 1] < 0.51 &&
      values.every(Number.isFinite);
    readback.unmap();
    if (!valid) throw new Error("WebGPU benchmark output validation failed.");
    return {
      p50Ms: Number(percentile(samples, 0.5).toFixed(3)),
      p90Ms: Number(percentile(samples, 0.9).toFixed(3)),
      iterations: RUNS,
      operation: `${SIZE.toLocaleString()} FP32 elements × ${SIZE / 64} workgroups`,
      timing:
        "Synchronized wall-clock (queue completion); includes dispatch and synchronization overhead",
    };
  } finally {
    input?.destroy();
    readback?.destroy();
    device?.destroy();
  }
}
function leb(n: number): number[] {
  const out: number[] = [];
  do {
    let b = n & 127;
    n >>>= 7;
    if (n) b |= 128;
    out.push(b);
  } while (n);
  return out;
}
function section(id: number, payload: number[]): number[] {
  return [id, ...leb(payload.length), ...payload];
}
function f32(value: number): number[] {
  const b = new ArrayBuffer(4);
  new DataView(b).setFloat32(0, value, true);
  return [...new Uint8Array(b)];
}
async function wasmBenchmark(
  signal: AbortSignal,
  stage: BenchmarkStage,
): Promise<MicrobenchmarkResult["wasm"]> {
  stage("WebAssembly scalar FP32 loop");
  const code = [
    2,
    1,
    0x7f,
    1,
    0x7d,
    0x43,
    ...f32(0.5),
    0x21,
    2,
    0x41,
    0,
    0x21,
    1,
    0x02,
    0x40,
    0x03,
    0x40,
    0x20,
    1,
    0x20,
    0,
    0x4f,
    0x0d,
    1,
    0x20,
    2,
    0x43,
    ...f32(0.99999),
    0x94,
    0x43,
    ...f32(0.000006),
    0x92,
    0x21,
    2,
    0x20,
    1,
    0x41,
    1,
    0x6a,
    0x21,
    1,
    0x0c,
    0,
    0x0b,
    0x0b,
    0x20,
    2,
    0x0b,
  ];
  const wasmBytes = [
    0,
    97,
    115,
    109,
    1,
    0,
    0,
    0,
    ...section(1, [1, 0x60, 1, 0x7f, 1, 0x7d]),
    ...section(3, [1, 0]),
    ...section(7, [1, 3, 114, 117, 110, 0, 0]),
    ...section(10, [1, ...leb(code.length), ...code]),
  ];
  const module = new WebAssembly.Module(Uint8Array.from(wasmBytes));
  const instance = new WebAssembly.Instance(module);
  const run = instance.exports.run as (count: number) => number;
  const count = SIZE * 8;
  for (let i = 0; i < WARMUP; i++) {
    check(signal);
    run(count);
  }
  const samples: number[] = [];
  let output = 0;
  for (let i = 0; i < RUNS; i++) {
    check(signal);
    const start = performance.now();
    output = run(count);
    samples.push(performance.now() - start);
    stage(`WASM sample ${i + 1}/${RUNS}`);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  if (!Number.isFinite(output) || output <= 0.5 || output >= 1)
    throw new Error("WASM benchmark output validation failed.");
  return {
    p50Ms: Number(percentile(samples, 0.5).toFixed(3)),
    p90Ms: Number(percentile(samples, 0.9).toFixed(3)),
    iterations: RUNS,
    operation: `${count.toLocaleString()} scalar FP32 update steps in a validated WebAssembly module`,
  };
}
export async function runMicrobenchmarks(
  signal: AbortSignal,
  onStage: BenchmarkStage = () => {},
): Promise<MicrobenchmarkResult> {
  const gpu = await gpuBenchmark(signal, onStage);
  const wasm = await wasmBenchmark(signal, onStage);
  return { gpu, wasm };
}
