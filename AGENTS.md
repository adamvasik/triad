# Monorepo Architecture Guide

This document describes the structure of the **Triad** SaaS monorepo so contributors and AI assistants can navigate, edit, and extend the codebase consistently.

---

## Root Layout

```text
/triad
├─ README.md
├─ LICENSE
├─ COMMERCIAL_LICENSE.md
├─ SECURITY.md
├─ package.json                # Root pnpm workspace scripts & overrides
├─ pnpm-workspace.yaml
├─ tsconfig.base.json
├─ .github/
│  ├─ ISSUE_TEMPLATE/
│  └─ workflows/ci.yml         # Build, Prisma validate, tests, Helm lint, Docker GHCR build
├─ infra/
│  ├─ docker-compose.yml       # Local Postgres, Redis, MinIO, API, Worker, Frontends, Nginx
│  ├─ charts/triad/            # Production Helm chart (HPA, PDB, RBAC, cert-manager)
│  ├─ k8s/cert-manager/        # ClusterIssuer manifests & deployment guide
│  └─ nginx/                   # Reverse proxy & SPA Nginx configurations
├─ packages/
│  ├─ config/                  # @triad/config — Zod DSL schema, safe evaluator, BindingEngine, PricingEngine
│  ├─ editor-mvp/              # @triad/editor-mvp — Visual no-code 3D configurator studio (React + R3F + React Flow)
│  └─ utils/                   # @triad/utils — Shared HMAC token hashing & AES encryption helpers
└─ services/
   ├─ api/                     # @triad/api — NestJS + Prisma multi-tenant Core REST API
   ├─ admin-ui/                # @triad/admin — React + Vite multi-tenant Admin Studio SPA
   ├─ preview-ui/              # preview-ui — React + Vite + R3F embeddable 3D/AR configurator SPA
   └─ worker/                  # @saas/worker — NestJS + BullMQ async asset, USDZ, thumbnail & PDF worker
```

---

## Packages (Shared Code)

- **`packages/config/` (`@triad/config`)**
  - Canonical Zod schema (`ConfigSchema`) and TypeScript types (`Config`, `Field`, `Binding`, `PricingRule`).
  - Safe JSONLogic-style expression evaluator (`evaluator.ts`) — no `eval()` or dynamic JS execution.
  - Deterministic multi-stage `BindingEngine` (`scaleByDimension`, `stretchGeometry`, `repeatModule`, `reflowLayout`, `moveWithAnchor`, `transform`, `setColor`, `setVisibility`).
  - Deterministic `PricingEngine` shared between client previews and server-side quote calculation.
- **`packages/editor-mvp/` (`@triad/editor-mvp`)**
  - Reusable visual 3D configurator studio components (React Three Fiber viewport, React Flow binding graph, scene inspector, field/condition/style editors, live preview controls).
- **`packages/utils/` (`@triad/utils`)**
  - Shared cryptographic hashing (`crypto.ts`) and symmetric encryption (`encryption.ts`) utilities.

---

## Services

- **`services/api/` (`@triad/api`)**
  - **NestJS + Prisma** multi-tenant backend connecting to PostgreSQL, Redis, and S3/MinIO.
  - Modules: Auth (RS256 JWT rotation, TOTP MFA, API keys), Organization & RBAC, Configs & versioning, Assets (signed URLs), Custom Domains & `cert-manager` TLS, Leads, Authoritative Quotes & PDFs, Stripe Billing, Public embed endpoints, Audit logs, Analytics, and OIDC SSO.
- **`services/admin-ui/` (`@triad/admin`)**
  - **React + Vite + Tailwind** multi-tenant studio and licensing landing page, embedding `@triad/editor-mvp`.
- **`services/preview-ui/` (`preview-ui`)**
  - **React + Vite + React Three Fiber** public configurator runtime with `public/embed.js` iframe SDK and iOS USDZ / WebXR AR support.
- **`services/worker/` (`@saas/worker`)**
  - **NestJS + BullMQ** background worker for glTF/GLB optimization, headless thumbnail generation, USDZ export, and quote PDF rendering, exposing `/health` and Prometheus `/metrics` on port `9091`.

---

## Conventions

- **Workspace Imports**
  - Packages are consumed via pnpm workspace links (`@triad/config`, `@triad/editor-mvp`, `@triad/utils`).
- **Docker**
  - Multi-stage builds with non-root runtime users and HTTP healthchecks (`/health` on API and worker, `/healthz` on frontends).
- **Database & Storage**
  - PostgreSQL + Prisma for relational tenant data and immutable quote snapshots.
  - Redis for BullMQ queues, rate-limit storage, and caching.
  - S3 / MinIO for 3D assets, textures, USDZ exports, thumbnails, and PDFs.
- **CI/CD**
  - GitHub Actions (`.github/workflows/ci.yml`) validates Prisma, builds all packages/services, runs the full Jest suite, lints the Helm chart, and builds Docker images.

---

## Local Startup Flow

1. Run `pnpm install` at the repository root.
2. Copy `.env.example` files into `.env.local` in `services/api/`, `services/worker/`, `services/admin-ui/`, and `services/preview-ui/`, and generate RS256 keys in `services/api/keys/`.
3. Start the stack with Docker Compose:
   ```bash
   pnpm run docker:up
   ```
4. Local endpoints:
   - Admin Studio → `http://localhost:3000`
   - Preview SPA → `http://localhost:3001/?demo=true`
   - Core API → `http://localhost:4000/health`
   - Worker Metrics → `http://localhost:9091/health`
