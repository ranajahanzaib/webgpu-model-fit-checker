#!/usr/bin/env node
import { decide } from "@gpufit/core";
import { parseReport, reportToMarkdown } from "@gpufit/report-schema";
import { readFile } from "node:fs/promises";
const path = process.argv[2];
if (!path || path === "--help" || path === "-h") {
  console.log("Usage: pnpm cli <report.json> [--markdown]");
  process.exit(0);
}
try {
  const report = parseReport(await readFile(path, "utf8"));
  const evaluated = decide(
    report.profile,
    {
      contextTokens: report.workload.context,
      outputTokens: 256,
      latencyTargetMs: 1500,
      preferOffline: false,
      knownGpuMemoryGiB: report.workload.knownGpuMemoryGiB,
    },
    report.estimatedWeightBytes,
  );
  const result = {
    ...report,
    verdict: evaluated.verdict,
    reasons: evaluated.reasons,
  };
  console.log(
    process.argv.includes("--markdown")
      ? reportToMarkdown(result)
      : JSON.stringify(result, null, 2),
  );
} catch (e) {
  console.error(
    `Could not evaluate GPUFit report: ${e instanceof Error ? e.message : String(e)}`,
  );
  process.exitCode = 1;
}
