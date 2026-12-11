export type Verdict =
  | "SHIP WEBGPU"
  | "SHIP WASM-ONLY"
  | "SHIP WITH SERVER FALLBACK"
  | "DO NOT SHIP CLIENT-SIDE"
  | "INSUFFICIENT EVIDENCE";
export type EvidenceKind =
  | "measured-local"
  | "official-documentation"
  | "artifact-metadata"
  | "calibrated-estimate"
  | "user-provided"
  | "unknown";
export interface ModelVariant {
  id: string;
  file: string;
  quantization: string;
  sizeBytes: number | null;
  revision: string | null;
  artifactMetadataVerified: boolean;
  runtimeVerified: boolean;
  source: string;
}
export interface ModelRecord {
  id: string;
  name: string;
  publisher: string;
  family: string;
  parameters: number | null;
  effectiveParameters: number | null;
  contextLength: number | null;
  license: string | null;
  artifactRepository: string;
  artifactBytes: number | null;
  quantization: string | null;
  tasks: string[];
  verified: boolean;
  source: string;
  licenseSource?: string | null;
  variants: ModelVariant[];
}
export interface Profile {
  webgpuApi: boolean;
  adapter: boolean;
  device: boolean;
  compute: boolean;
  wasm: boolean;
  simd: boolean;
  threads: boolean;
  sharedArrayBuffer: boolean;
  cpuCores: number | null;
  deviceMemoryGiB: number | null;
  secureContext: boolean;
  browser: string;
  vendor: string | null;
  deviceName: string | null;
  limits: Record<string, number>;
  classification: string;
  os?: string | null;
  workers?: boolean;
  crossOriginIsolated?: boolean;
  storageQuotaBytes?: number | null;
  storageUsageBytes?: number | null;
  network?: {
    effectiveType?: string | null;
    downlinkMbps?: number | null;
    saveData?: boolean;
  } | null;
  adapterFeatures?: string[];
  fallbackAdapter?: boolean | null;
  deviceCreationError?: string | null;
}
export interface Workload {
  contextTokens: number;
  outputTokens: number;
  latencyTargetMs: number;
  preferOffline: boolean;
  knownGpuMemoryGiB?: number | null;
  maxDownloadBytes?: number | null;
  memoryBudgetBytes?: number | null;
  minimumTokensPerSecond?: number | null;
  batchSize?: number;
  concurrentRequests?: number;
}
export interface MemoryBreakdown {
  weightsBytes: number | null;
  kvCacheBytes: number | null;
  runtimeOverheadBytes: number | null;
  activationReserveBytes: number | null;
  estimatedTotalBytes: number | null;
  confidence: "lower-bound" | "heuristic" | "architecture-based" | "unknown";
  notes: string[];
}
export function estimateMemoryBytes(
  parameters: number | null,
  bits: number,
  contextTokens: number,
  kvBytesPerToken: number | null = null,
): number | null {
  if (
    parameters == null ||
    !Number.isFinite(parameters) ||
    parameters < 0 ||
    !Number.isFinite(bits) ||
    bits <= 0
  )
    return null;
  return Math.ceil(
    (parameters * bits) / 8 +
      (kvBytesPerToken == null ? 0 : kvBytesPerToken * contextTokens),
  );
}
/** The generic estimate deliberately exposes its assumptions; it is not a runtime fit guarantee. */
export function estimateMemory(
  model: Pick<ModelRecord, "parameters">,
  bits: number,
  workload: Workload,
  options: {
    kvBytesPerToken?: number | null;
    runtimeOverheadRatio?: number;
    activationReserveBytes?: number | null;
  } = {},
): MemoryBreakdown {
  const weightsBytes = estimateMemoryBytes(model.parameters, bits, 0);
  const kvBytesPerToken = options.kvBytesPerToken ?? null;
  const kvCacheBytes =
    kvBytesPerToken == null
      ? null
      : Math.ceil(
          kvBytesPerToken *
            workload.contextTokens *
            (workload.batchSize ?? 1) *
            (workload.concurrentRequests ?? 1),
        );
  const runtimeOverheadBytes =
    weightsBytes == null
      ? null
      : Math.ceil(weightsBytes * (options.runtimeOverheadRatio ?? 0.2));
  const activationReserveBytes = options.activationReserveBytes ?? null;
  const estimatedTotalBytes =
    weightsBytes == null ||
    kvCacheBytes == null ||
    activationReserveBytes == null
      ? null
      : weightsBytes +
        kvCacheBytes +
        (runtimeOverheadBytes ?? 0) +
        activationReserveBytes;
  const notes = [
    "Weight size is an arithmetic estimate from parameter count and assumed bits, not a measured artifact size.",
  ];
  if (kvCacheBytes == null)
    notes.push(
      "KV cache is unknown because architecture-specific bytes per token were not supplied.",
    );
  if (activationReserveBytes == null)
    notes.push("Activation and temporary-buffer memory is unknown.");
  notes.push(
    "Browser deviceMemory and WebGPU limits are not treated as available VRAM.",
  );
  return {
    weightsBytes,
    kvCacheBytes,
    runtimeOverheadBytes,
    activationReserveBytes,
    estimatedTotalBytes,
    confidence:
      weightsBytes == null
        ? "unknown"
        : kvCacheBytes == null || activationReserveBytes == null
          ? "lower-bound"
          : "heuristic",
    notes,
  };
}
export type CompatibilityState =
  | "Verified fit"
  | "Likely fit"
  | "Conditional fit"
  | "Unverified"
  | "Incompatible"
  | "Insufficient evidence";
export interface Configuration {
  model: ModelRecord;
  runtime: "webgpu" | "wasm";
  variant: ModelVariant;
  weightBits: number;
  requiredFeatures?: string[];
}
export interface ConstraintResult {
  name: string;
  state: "pass" | "fail" | "unknown";
  detail: string;
}
export interface Evaluation {
  configuration: Configuration;
  state: CompatibilityState;
  score: number | null;
  constraints: ConstraintResult[];
  primaryReason: string;
  confidence: number;
}
/** Deterministic ranking. Hard failures are filtered ahead of all preference scoring; unknown never passes. */
export function rankConfigurations(
  profile: Profile | null,
  workload: Workload,
  configurations: Configuration[],
): Evaluation[] {
  return configurations
    .map((configuration): Evaluation => {
      const c = configuration;
      const constraints: ConstraintResult[] = [];
      const add = (
        name: string,
        state: ConstraintResult["state"],
        detail: string,
      ) => constraints.push({ name, state, detail });
      if (!profile) {
        add("browser profile", "unknown", "Run the capability check.");
      } else if (c.runtime === "webgpu") {
        add(
          "WebGPU compute",
          profile.compute ? "pass" : profile.adapter ? "unknown" : "fail",
          profile.compute
            ? "A local compute validation passed."
            : profile.adapter
              ? "An adapter exists, but compute has not passed."
              : "No WebGPU adapter is available.",
        );
      } else
        add(
          "WebAssembly",
          profile.wasm ? "pass" : "fail",
          profile.wasm
            ? "WebAssembly is available."
            : "WebAssembly is unavailable.",
        );
      const bytes = c.variant.sizeBytes ?? c.model.artifactBytes;
      add(
        "artifact size",
        bytes == null ? "unknown" : "pass",
        bytes == null
          ? "Exact artifact size is unknown."
          : `Artifact metadata reports ${bytes} bytes.`,
      );
      if (workload.maxDownloadBytes != null)
        add(
          "download budget",
          bytes == null
            ? "unknown"
            : bytes <= workload.maxDownloadBytes
              ? "pass"
              : "fail",
          bytes == null
            ? "Cannot compare an unknown artifact size."
            : `${bytes} bytes versus ${workload.maxDownloadBytes} byte limit.`,
        );
      if (c.model.contextLength != null)
        add(
          "context length",
          workload.contextTokens <= c.model.contextLength ? "pass" : "fail",
          `${workload.contextTokens} requested; ${c.model.contextLength} listed.`,
        );
      else add("context length", "unknown", "Model context limit is unknown.");
      const weightEstimate = estimateMemoryBytes(
        c.model.parameters,
        c.weightBits,
        0,
      );
      const memoryBudget =
        workload.memoryBudgetBytes ??
        (workload.knownGpuMemoryGiB == null
          ? null
          : workload.knownGpuMemoryGiB * 1024 ** 3);
      if (memoryBudget != null)
        add(
          "memory lower bound",
          weightEstimate == null
            ? "unknown"
            : weightEstimate < memoryBudget
              ? "pass"
              : "fail",
          weightEstimate == null
            ? "Weight estimate is unknown."
            : `Weight estimate ${weightEstimate} bytes; budget ${memoryBudget} bytes. This excludes runtime, cache and activations.`,
        );
      else
        add(
          "memory budget",
          "unknown",
          "No explicit memory budget is available.",
        );
      if (workload.preferOffline)
        add(
          "offline support",
          "unknown",
          bytes == null
            ? "Offline artifact size and caching behavior are unknown."
            : "Artifact metadata exists, but browser caching and offline runtime behavior have not been validated.",
        );
      if (c.requiredFeatures?.length) {
        const features = profile?.adapterFeatures;
        add(
          "adapter features",
          !features
            ? "unknown"
            : c.requiredFeatures.every((f) => features.includes(f))
              ? "pass"
              : "fail",
          !features
            ? "Adapter feature list is unavailable."
            : `Required: ${c.requiredFeatures.join(", ")}.`,
        );
      }
      const fails = constraints.filter((x) => x.state === "fail").length,
        unknowns = constraints.filter((x) => x.state === "unknown").length;
      const runtimeOk = constraints[0].state === "pass";
      const state: CompatibilityState = fails
        ? "Incompatible"
        : !runtimeOk || unknowns === constraints.length
          ? "Insufficient evidence"
          : c.variant.runtimeVerified &&
              c.variant.artifactMetadataVerified &&
              unknowns === 0
            ? "Verified fit"
            : unknowns === 0
              ? "Likely fit"
              : "Conditional fit";
      const score = fails
        ? null
        : Math.max(
            0,
            100 -
              unknowns * 16 -
              (c.runtime === "webgpu" ? 0 : 8) -
              (bytes ? Math.min(30, (bytes / 1024 ** 3) * 5) : 10),
          );
      const primaryReason = fails
        ? constraints.find((x) => x.state === "fail")!.detail
        : unknowns
          ? `${unknowns} constraints remain unknown; unknown evidence was not counted as passing.`
          : `All configured constraints passed using available metadata.`;
      return {
        configuration: c,
        state,
        score,
        constraints,
        primaryReason,
        confidence: Math.max(
          0,
          Math.round(
            ((constraints.length - unknowns) / constraints.length) * 100,
          ),
        ),
      };
    })
    .sort((a, b) => {
      if (a.score == null) return 1;
      if (b.score == null) return -1;
      return b.score - a.score;
    });
}
export function decide(
  profile: Profile | null,
  workload: Workload,
  requiredBytes: number | null,
): { verdict: Verdict; reasons: string[] } {
  if (!profile)
    return {
      verdict: "INSUFFICIENT EVIDENCE",
      reasons: [
        "Run the local capability check before evaluating deployment options.",
      ],
    };
  if (!profile.wasm)
    return {
      verdict: "DO NOT SHIP CLIENT-SIDE",
      reasons: ["WebAssembly is unavailable in this environment."],
    };
  if (requiredBytes == null)
    return {
      verdict: "INSUFFICIENT EVIDENCE",
      reasons: [
        "Model artifact size or parameter metadata is unknown; no memory fit can be established.",
      ],
    };
  const gpuBytes =
    workload.knownGpuMemoryGiB == null
      ? null
      : workload.knownGpuMemoryGiB * 1024 ** 3;
  if (gpuBytes != null && requiredBytes >= gpuBytes)
    return {
      verdict: "DO NOT SHIP CLIENT-SIDE",
      reasons: [
        "The weight-only lower bound already meets or exceeds the user-provided GPU memory capacity.",
        "Runtime overhead and KV cache would require additional memory.",
      ],
    };
  if (profile.compute)
    return {
      verdict: "SHIP WITH SERVER FALLBACK",
      reasons: [
        "A real WebGPU compute validation passed, but no exact model and runtime inference has been measured.",
        "The browser memory hint is not available VRAM; a server fallback covers model load failures, memory pressure, and untested devices.",
      ],
    };
  if (profile.adapter)
    return {
      verdict: "SHIP WITH SERVER FALLBACK",
      reasons: [
        "WebGPU adapter exists but the compute validation did not pass.",
        "A server fallback protects unsupported devices.",
      ],
    };
  if (workload.latencyTargetMs < 500)
    return {
      verdict: "SHIP WITH SERVER FALLBACK",
      reasons: [
        "The requested latency target cannot be verified locally without a real model benchmark.",
      ],
    };
  return {
    verdict: "INSUFFICIENT EVIDENCE",
    reasons: [
      "Available browser signals do not establish that this model fits or meets the workload.",
    ],
  };
}
