# GPUFit

[![CI](https://github.com/ranajahanzaib/webgpu-model-fit-checker/actions/workflows/ci.yml/badge.svg)](https://github.com/ranajahanzaib/webgpu-model-fit-checker/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

GPUFit is a local-first browser AI readiness analyzer. It checks browser capabilities, runs bounded WebGPU and WebAssembly microbenchmarks, and produces conservative deployment guidance while keeping hardware data on-device.

![GPUFit model fit overview dashboard showing Deployment Verdict, Device capability snapshot, Model fit matrix, and Workload configuration](docs/screenshots/overview.png)

**Current capabilities:** browser capability checks, bounded GPU/WASM microbenchmarks, conservative model-fit estimates, and local JSON/Markdown reports. The project does not yet run model inference or estimate model tokens per second. Treat all weight estimates as lower bounds, not proof that a model will run. See [current capabilities and limitations](docs/current-capabilities.md).

## Start

Requires Node.js 22 or newer and pnpm 12.3.4.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open `http://localhost:3000` (or pass `-p <port>` if port 3000 is in use). No API key or model download is required. `pnpm build` creates a static export in `apps/web/out`; `pnpm deploy` publishes it with Wrangler after Cloudflare authentication. See [deployment instructions](docs/deployment.md).

## What it does

- Checks secure context, WebGPU adapter/device creation, a validated compute result, WASM SIMD, and browser-exposed CPU/memory hints.
- Runs an opt-in, bounded WebGPU dispatch and WebAssembly scalar FP32 microbenchmark with warmups, 20 samples, p50/p90, output validation, synchronization disclosure, and cancellation.
- Keeps unavailable and privacy-restricted values unknown.
- Lists five requested model families with source links. The SmolLM2 q4f16 artifact is pinned to a full revision with exact bytes; runtime execution is still unverified. Other exact variant manifests remain unknown.
- Estimates only weight bytes from a user-selected bit-width assumption and parameter metadata. Runtime memory, KV cache, activations and allocator overhead are excluded.
- Produces an explainable conservative verdict, validated JSON and Markdown reports, and a CLI that re-evaluates imported reports.
- Exposes the shared typed evaluation API through the internal `packages/sdk` workspace package.

## Screenshots

### Model Fit Matrix & Workload Configuration

Compare model parameter counts, weight-only lower bounds (or verified artifact sizes where available), and test deployment constraints across bit-width assumptions, context lengths, and optional user-provided GPU memory.

![Model fit matrix and workload configuration panel](docs/screenshots/model-fit-matrix.png)

### Benchmark Lab & Evidence Breakdown

Run opt-in local WebGPU and WebAssembly microbenchmarks (`p50` / `p90` latency) and inspect the exact evidence and constraints behind each conservative verdict.

![Benchmark lab p50/p90 results, evidence constraints, and verdict rationale](docs/screenshots/benchmark-lab.png)

## Workspace

- `apps/web`: static Next.js dashboard and metadata endpoints.
- `packages/browser-probe`: browser-only WebGPU/WASM checks.
- `packages/core`: portable estimator and decision logic.
- `packages/report-schema`: size-limited Zod report validation and Markdown rendering.
- `packages/sdk`: shared typed evaluation API.
- `packages/cli`: report re-evaluation from JSON.
- `data/catalog`: versioned catalog records and provenance.
- `docs`: methodology, architecture, deployment and limitations.

## Evidence rules

Adapter limits are not VRAM. `navigator.deviceMemory` is a rough system memory class, not free RAM or GPU memory. Parameter-derived weight estimates are lower bounds, not artifact download sizes. Performance is unknown until a real model is loaded and timed. The five initial catalog entries are not asserted runtime-compatible.

## Cloudflare

The application uses a static export and serves small JSON metadata files from `/api/*.json`; inference and all hardware probing stay in the browser. Authenticate Wrangler with a Cloudflare account, then run `pnpm deploy`. Headers include a baseline CSP and cache policy. Cross-origin isolation is not enabled, so shared-memory threading may be unavailable.

## Development

```bash
pnpm typecheck
pnpm test
pnpm catalog:validate
pnpm build
```

See the [architecture](docs/architecture.md), [benchmark methodology](docs/benchmark-methodology.md), [memory estimation](docs/memory-estimation.md), [model catalog](docs/model-catalog.md), [privacy policy](docs/privacy.md), [security policy](.github/SECURITY.md), and [contribution guide](CONTRIBUTING.md).

## Reports and CLI

Use **Export JSON** or **Export Markdown** in the dashboard. JSON import is limited to 1 MB and validated against the versioned report schema. Re-evaluate a saved report from the workspace with:

```bash
pnpm cli path/to/gpufit-report.json
pnpm cli path/to/gpufit-report.json --markdown
```

Example `--markdown` output:

```markdown
# GPUFit deployment report

- Created: 2026-12-11T11:30:00.000Z
- Verdict: **SHIP WITH SERVER FALLBACK**
- Model: SmolLM2 360M Instruct (HuggingFaceTB/SmolLM2-360M-Instruct)
- Workload assumption: 4,096 context tokens, 4-bit assumed weights
- Estimated weights: 0.17 GiB (weight-only lower bound)
- Artifact: 272,400,000 bytes
- Browser: Chrome 152
- WebGPU compute validated: Yes
- Local benchmark: WebGPU p50 4 ms; WebAssembly p50 1.4 ms
```

## Privacy

GPUFit makes no telemetry or benchmark uploads. Reports are downloaded by explicit user action. Model metadata points to external Hugging Face pages; opening them contacts Hugging Face.

## License & Custom Work

[![Hire me](https://img.shields.io/badge/Open%20to%20work-work%40withrana.com-brightgreen)](mailto:work@withrana.com) [![LinkedIn](https://img.shields.io/badge/LinkedIn-workwithrana-0A66C2?style=flat&logo=linkedin&logoColor=white)](https://www.linkedin.com/in/workwithrana)
[![Upwork](https://img.shields.io/badge/Upwork-Hire%20Me-14A800?style=flat&logo=upwork&logoColor=white)](https://www.upwork.com/freelancers/~01bbcf6edb91a8df5f)
[![Contra](https://img.shields.io/badge/Contra-Hire%20Me-000000?style=flat)](https://contra.com/ranajahanzaib/)

**License:** MIT, see [LICENSE](LICENSE). Free for personal, academic, and commercial use. Model weights and their model-specific licenses remain governed by their respective publishers; the repository license does not relicense them.

**Author:** Rana Jahanzaib

**Need this built for your stack?** Email me what you're working on: work@withrana.com
