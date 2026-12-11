import { describe, expect, it } from "vitest";
import {
  decide,
  estimateMemory,
  estimateMemoryBytes,
  rankConfigurations,
  type Configuration,
  type ModelRecord,
  type Profile,
} from "../src/index";
const base: Profile = {
  webgpuApi: true,
  adapter: true,
  device: true,
  compute: true,
  wasm: true,
  simd: true,
  threads: false,
  sharedArrayBuffer: false,
  cpuCores: 8,
  deviceMemoryGiB: 8,
  secureContext: true,
  browser: "Test",
  vendor: null,
  deviceName: null,
  limits: {},
  classification: "unknown",
};
describe("conservative fit reasoning", () => {
  it("estimates weight-only lower bounds", () =>
    expect(estimateMemoryBytes(1_000_000, 4, 4096)).toBe(500_000));
  it("keeps missing parameter count unknown", () =>
    expect(estimateMemoryBytes(null, 4, 4096)).toBeNull());
  it("returns insufficient evidence without a profile", () =>
    expect(
      decide(
        null,
        {
          contextTokens: 4096,
          outputTokens: 128,
          latencyTargetMs: 1000,
          preferOffline: false,
        },
        1,
      ).verdict,
    ).toBe("INSUFFICIENT EVIDENCE"));
  it("does not infer WebGPU fit from adapter alone", () =>
    expect(
      decide(
        { ...base, compute: false },
        {
          contextTokens: 4096,
          outputTokens: 128,
          latencyTargetMs: 1500,
          preferOffline: false,
        },
        4 * 1024 ** 3,
      ).verdict,
    ).toBe("SHIP WITH SERVER FALLBACK"));
  it("does not treat device memory class as GPU capacity", () =>
    expect(
      decide(
        { ...base, deviceMemoryGiB: 128 },
        {
          contextTokens: 4096,
          outputTokens: 128,
          latencyTargetMs: 1500,
          preferOffline: false,
        },
        1,
      ).verdict,
    ).toBe("SHIP WITH SERVER FALLBACK"));
  it("rejects a model whose weight lower bound exceeds user-provided GPU memory", () =>
    expect(
      decide(
        base,
        {
          contextTokens: 4096,
          outputTokens: 128,
          latencyTargetMs: 1500,
          preferOffline: false,
          knownGpuMemoryGiB: 0.1,
        },
        1024 ** 3,
      ).verdict,
    ).toBe("DO NOT SHIP CLIENT-SIDE"));
  it("never presents unknown model footprint as a fit", () =>
    expect(
      decide(
        base,
        {
          contextTokens: 4096,
          outputTokens: 128,
          latencyTargetMs: 1500,
          preferOffline: false,
        },
        null,
      ).verdict,
    ).toBe("INSUFFICIENT EVIDENCE"));
});
const model: ModelRecord = {
  id: "tiny",
  name: "Tiny",
  publisher: "x",
  family: "x",
  parameters: 100,
  effectiveParameters: null,
  contextLength: 8192,
  license: "MIT",
  artifactRepository: "x",
  artifactBytes: 1000,
  quantization: "q4",
  tasks: ["text-generation"],
  verified: false,
  source: "x",
  variants: [],
};
const variant = {
  id: "q4",
  file: "model.onnx",
  quantization: "q4",
  sizeBytes: 1000,
  revision: "abc",
  artifactMetadataVerified: true,
  runtimeVerified: false,
  source: "x",
};
describe("planning estimates and ranking", () => {
  it("keeps incomplete memory components unknown rather than inventing cache size", () => {
    const estimate = estimateMemory({ parameters: 1_000_000 }, 4, {
      contextTokens: 4096,
      outputTokens: 128,
      latencyTargetMs: 1000,
      preferOffline: false,
    });
    expect(estimate.weightsBytes).toBe(500_000);
    expect(estimate.kvCacheBytes).toBeNull();
    expect(estimate.estimatedTotalBytes).toBeNull();
  });
  it("marks architecture supplied cache sizing as an estimate", () => {
    const estimate = estimateMemory(
      { parameters: 1_000_000 },
      4,
      {
        contextTokens: 10,
        outputTokens: 1,
        latencyTargetMs: 1000,
        preferOffline: false,
        batchSize: 2,
      },
      { kvBytesPerToken: 64, activationReserveBytes: 1024 },
    );
    expect(estimate.kvCacheBytes).toBe(1280);
    expect(estimate.estimatedTotalBytes).not.toBeNull();
    expect(estimate.confidence).toBe("heuristic");
  });
  it("ranks configurations but leaves missing constraints uncertain", () => {
    const configs: Configuration[] = [
      { model, variant, weightBits: 4, runtime: "webgpu" },
      { model, variant, weightBits: 4, runtime: "wasm" },
    ];
    const result = rankConfigurations(
      base,
      {
        contextTokens: 1024,
        outputTokens: 64,
        latencyTargetMs: 1000,
        preferOffline: false,
        maxDownloadBytes: 2000,
      },
      configs,
    );
    expect(result[0].score).not.toBeNull();
    expect(result[0].constraints.some((x) => x.state === "unknown")).toBe(true);
    expect(result[0].state).toBe("Conditional fit");
  });
  it("hard incompatibility overrides ranking score", () => {
    const result = rankConfigurations(
      base,
      {
        contextTokens: 9000,
        outputTokens: 64,
        latencyTargetMs: 1000,
        preferOffline: false,
      },
      [{ model, variant, weightBits: 4, runtime: "webgpu" }],
    );
    expect(result[0].state).toBe("Incompatible");
    expect(result[0].score).toBeNull();
  });
});
