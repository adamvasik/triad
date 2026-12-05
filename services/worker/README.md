# Triad Background Worker (`@saas/worker`)

Headless NestJS + BullMQ worker service responsible for asynchronous 3D asset optimization, mobile AR conversion, thumbnail generation, and quote PDF rendering backed by Redis and S3/MinIO.

---

## Queues & Job Processors

Registered in `src/app.module.ts` with exponential retry backoff (`3` attempts):

- **`asset-processing` (`src/jobs/asset-processing.job.ts`)** — Processes and optimizes uploaded `.glb` / glTF 3D assets using `@gltf-transform` and writes derivative artifacts back to S3/MinIO.
- **`thumbnail-generation` (`src/jobs/thumbnail-generation.job.ts`)** — Generates preview thumbnails for uploaded 3D models and quote snapshots.
- **`usdz-conversion` (`src/jobs/usdz-conversion.job.ts`)** — Exports iOS Quick Look `.usdz` assets when `usd_from_gltf` is available (skips gracefully if the binary is not installed).
- **`pdf-generation` (`src/jobs/pdf-generation.job.ts`)** — Renders branded customer quote PDFs using `pdfkit` and uploads them to object storage.

---

## Health & Observability

The worker exposes a lightweight HTTP server on `WORKER_METRICS_PORT` (default `9091`) in `src/main.ts`:

- `GET /health` & `GET /healthz` — JSON readiness probe for Docker Compose and Kubernetes.
- `GET /metrics` — Prometheus metrics endpoint (`prom-client`) alongside structured Pino logging and optional Sentry error reporting.

---

## Environment Variables

Copy `services/worker/.env.example` to `services/worker/.env.local` and ensure PostgreSQL, Redis, and MinIO/S3 connection settings match `services/api/.env.local`.

---

## Commands

Run from the repository root:

```bash
# Build shared packages first if not already built
pnpm run build:packages

# Start worker in watch mode
pnpm --filter @saas/worker dev

# Production build
pnpm --filter @saas/worker build

# Run Jest unit & integration tests
pnpm --filter @saas/worker test
```

---

## License

Governed by the root [Triad Source-Available Evaluation License](../../LICENSE). Commercial licensing terms are available in [COMMERCIAL_LICENSE.md](../../COMMERCIAL_LICENSE.md).
