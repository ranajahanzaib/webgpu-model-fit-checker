# Contributing

Contributions are welcome. For substantial changes, open an issue first so the scope can be discussed before implementation.

## Development setup

Requirements: Node.js 22 or newer and pnpm 12.3.4. Clone the repository and install the locked dependencies:

```bash
git clone https://github.com/ranajahanzaib/webgpu-model-fit-checker.git
cd webgpu-model-fit-checker
pnpm install --frozen-lockfile
pnpm dev
```

## Before opening a pull request

Run the checks used in continuous integration:

```bash
pnpm catalog:validate
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Include tests for behavioral changes. Keep browser-derived values on-device, preserve unknown values, and distinguish measured results from assumptions. Catalog changes should include source links and immutable artifact revisions for metadata marked verified. Do not add model weights, credentials, or generated build output.

Open a pull request against `main` with a concise summary, relevant issue links, and the checks that were run. Follow the [Code of Conduct](CODE_OF_CONDUCT.md).
