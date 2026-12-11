import { probeBrowser } from "@gpufit/browser-probe";
import {
  decide,
  estimateMemoryBytes,
  type ModelRecord,
  type Profile,
  type Workload,
} from "@gpufit/core";
import { reportSchema, type GPUFitReport } from "@gpufit/report-schema";
export { decide, estimateMemoryBytes, probeBrowser, reportSchema };
export type { GPUFitReport, ModelRecord, Profile, Workload };
export function evaluateProfile(
  profile: Profile,
  workload: Workload,
  parameters: number | null,
  bits: number,
) {
  const estimatedWeightBytes = estimateMemoryBytes(
    parameters,
    bits,
    workload.contextTokens,
  );
  return {
    estimatedWeightBytes,
    ...decide(profile, workload, estimatedWeightBytes),
  };
}
