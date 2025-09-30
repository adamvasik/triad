# Monorepo Architecture Guide (for AI + Humans)

This document describes the structure of our **SaaS Monorepo** so agents, AI assistants, and developers can understand how to navigate, edit, and extend the codebase.

---

## 📦 Root
/triad
├─ README.md
├─ package.json (workspace manager)
├─ pnpm-workspace.yaml / turbo.json / nx.json
├─ .github/workflows/ci.yml
├─ infra/                  # Helm charts, k8s manifests, terraform
│  ├─ charts/
│  └─ k8s/
├─ packages/
│  ├─ shared/              # TS types, JSON schema, expression evaluator wrapper
│  ├─ config-validator/    # runtime validator & JSONLogic wrappers
│  └─ ui-kit/              # design tokens, UI components (used by studio)
├─ services/
│  ├─ api/                 # Nest (auth, configs, pricing, domains)
│  ├─ admin-ui/            # React studio (config editor)
│  ├─ preview-ui/          # public SPA for embedded configurator (React + r3f)
│  ├─ worker/              # worker (thumbnail, usdz conversion, gltfopt)
│  ├─ asset-processor/     # small service for gltf-transform, conversion
│  └─ webhook-relay/       # optional: deliver notifications/webhooks
├─ infra-scripts/          # local infra helpers (create local certs etc.)
└─ scripts/


---

## 📚 Packages (shared code)

Reusable libraries, published internally as `@saas/*`.

- **`packages/shared/`**
  - TypeScript interfaces & DTOs (`Config`, `PricingRule`, etc.)
  - Shared enums and constants.
- **`packages/config-schema/`**
  - JSON Schema + Zod validators for configs.
  - Ensures configs are validated consistently across backend/frontend.
- **`packages/utils/`**
  - JSONLogic wrappers, math/unit helpers, small utilities.

---

## ⚙️ Services

Top-level applications and microservices. Each has its own `package.json` and `Dockerfile`.

- **`services/api/`**
  - **NestJS** backend.
  - Responsible for: Auth, Orgs, Configs, Assets, Domains, Pricing Engine.
  - Exposes REST/GraphQL APIs.
  - Connects to Postgres + Redis + S3.

- **`services/admin-ui/`**
  - **React + Vite** frontend (config studio for admins).
  - Uses shared packages for schema/types.
  - Served via nginx in production.

- **`services/preview-ui/`**
  - **React + Vite + r3f (three.js)** frontend (embedded configurator).
  - Loads configs, applies bindings, renders product previews.
  - Served via nginx in production.

- **`services/worker/`**
  - **NestJS worker** (BullMQ / Redis).
  - Background jobs: asset processing, glTF validation, thumbnail generation, USDZ export.
  - Runs headless (no HTTP server).

- **(optional) `services/asset-processor/`**
  - Could be split out if heavy GPU tasks (gltf-transform, compression, conversion) need scaling separately.

---

## 🐳 Infrastructure

- **`infra/docker-compose.yml`**
  - Local dev environment: Postgres, Redis, MinIO (S3 mock), API, Worker, Frontends.
- **`infra/k8s/`**
  - Kubernetes manifests or Helm charts for production.
- **`infra/nginx/`**
  - Nginx configs (frontend serving, caching, CSP headers).
- **`infra/scripts/`**
  - Helper scripts (DB migrations, local certs, seeding).

---

## 🔗 Conventions

- **TypeScript paths**
  - `@shared/*` → `packages/shared/src/*`
  - `@config-schema/*` → `packages/config-schema/src/*`
  - `@utils/*` → `packages/utils/src/*`

- **Docker**
  - Multi-stage builds.
  - Non-root runtime users.
  - Healthchecks (`/health` endpoint in API).

- **Database**
  - Postgres for relational data.
  - Redis for queues & caching.
  - S3/MinIO for assets.

- **CI/CD**
  - GitHub Actions builds Docker images per service.
  - Tags: `sha-xxxx` + semver.
  - Deploy via Helm to Kubernetes.

---

## 🚀 Startup Flow (local)

1. Run `pnpm install` at root.
2. Start everything with Docker Compose:

   ```bash
   docker compose -f infra/docker-compose.yml up --build
   ```
3. Services:
    API → http://localhost:4000
    Admin UI → http://localhost:3000
    Preview UI → http://localhost:3001