# Deployment

The web app uses Next.js static export and Cloudflare Workers Static Assets. The `/api/*.json` files are static metadata and health documents; they are not a dynamic Worker API. Build with `pnpm build`, authenticate Wrangler with a Cloudflare account, then run `pnpm deploy` from the repository root. A Cloudflare account is required to deploy; no account credentials or secrets are needed to build locally. Baseline response headers are in `apps/web/public/_headers`. Cross-origin isolation headers (COOP/COEP) are not configured, so shared-memory threading may be unavailable.
