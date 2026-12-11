import { readFile } from "node:fs/promises";
const path = process.argv[2];
if (!path) {
  console.log("Usage: pnpm cli <report.json>");
  process.exit(0);
}
try {
  const raw = JSON.parse(await readFile(path, "utf8"));
  if (!raw.profile || !raw.verdict)
    throw new Error("Expected GPUFit report with profile and verdict.");
  console.log(
    JSON.stringify(
      {
        verdict: raw.verdict,
        createdAt: raw.createdAt ?? null,
        profile: raw.profile,
      },
      null,
      2,
    ),
  );
} catch (e) {
  console.error(
    `Could not evaluate report: ${e instanceof Error ? e.message : String(e)}`,
  );
  process.exitCode = 1;
}
