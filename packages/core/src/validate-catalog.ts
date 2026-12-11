import { readFile } from "node:fs/promises";
const doc = JSON.parse(
  await readFile(
    new URL("../../../data/catalog/models.json", import.meta.url),
    "utf8",
  ),
);
const ids = new Set<string>();
for (const m of doc.models) {
  if (!m.id || ids.has(m.id))
    throw new Error(`Missing or duplicate model id: ${m.id}`);
  ids.add(m.id);
  if (!m.source.startsWith("https://") || !m.artifactRepository)
    throw new Error(`Invalid provenance for ${m.id}`);
  if (m.verified && (m.artifactBytes == null || m.license == null))
    throw new Error(`Verified record missing artifact size/license: ${m.id}`);
  for (const v of m.variants ?? []) {
    if (
      v.artifactMetadataVerified &&
      (!v.sizeBytes || !v.revision || !v.source.includes(v.revision))
    )
      throw new Error(
        `Verified variant missing immutable artifact metadata: ${m.id}/${v.id}`,
      );
    if (v.runtimeVerified && !v.artifactMetadataVerified)
      throw new Error(
        `Runtime-verified variant lacks artifact provenance: ${m.id}/${v.id}`,
      );
  }
}
if (doc.models.length < 5) throw new Error("Mandatory catalog entries missing");
console.log(
  `Validated ${doc.models.length} catalog records (metadata remains conservative).`,
);
