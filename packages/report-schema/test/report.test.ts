import { describe, expect, it } from "vitest";
import { parseReport, reportToMarkdown } from "../src/index";
const valid = {
  schemaVersion: 1,
  createdAt: "2026-12-09T00:00:00.000Z",
  profile: null,
  model: {
    id: "test/model",
    name: "Model",
    publisher: "Test",
    family: "Test",
    parameters: 1000,
    effectiveParameters: null,
    contextLength: null,
    license: null,
    artifactRepository: "test/model",
    artifactBytes: null,
    quantization: null,
    tasks: ["text-generation"],
    verified: false,
    source: "https://huggingface.co/test/model",
    licenseSource: null,
    variants: [],
  },
  benchmark: null,
  workload: { context: 4096, bits: 4, knownGpuMemoryGiB: null },
  estimatedWeightBytes: 500,
  verdict: "INSUFFICIENT EVIDENCE",
  reasons: ["No local profile."],
};
describe("report schema", () => {
  it("accepts a versioned report and renders markdown", () => {
    const report = parseReport(JSON.stringify(valid));
    expect(report.verdict).toBe("INSUFFICIENT EVIDENCE");
    expect(reportToMarkdown(report)).toContain("# GPUFit deployment report");
  });
  it("rejects unknown schema versions", () =>
    expect(() =>
      parseReport(JSON.stringify({ ...valid, schemaVersion: 2 })),
    ).toThrow());
  it("enforces the import size limit", () =>
    expect(() => parseReport(" ".repeat(1_000_001))).toThrow(/1 MB/));
});
