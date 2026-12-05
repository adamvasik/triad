<p align="center">
  <img src="services/admin-ui/public/triad_logo_horizontal.png" alt="Triad" width="260" />
</p>

<h1 align="center">Triad — Multi-Tenant 3D Product Configurator SaaS Platform</h1>

<p align="center">
  <strong>Turnkey, config-driven 3D &amp; AR product configurator platform with a visual no-code studio, server-authoritative pricing, custom domain TLS, and full commercial source-code licensing.</strong>
</p>

<p align="center">
  <a href="#commercial-licensing"><img src="https://img.shields.io/badge/License-Source--Available%20%7C%20Commercial%20Available-007BFF?style=flat-square" alt="License: Source-Available | Commercial Available" /></a>
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/NestJS-11-E0234E?style=flat-square&logo=nestjs&logoColor=white" alt="NestJS" />
  <img src="https://img.shields.io/badge/React-19%20%2B%20Three.js%20%2F%20R3F-087EA4?style=flat-square&logo=react&logoColor=white" alt="React 19 + Three.js" />
  <img src="https://img.shields.io/badge/PostgreSQL%20%2B%20Prisma-6-2D3748?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL + Prisma" />
  <img src="https://img.shields.io/badge/Redis%20%2B%20BullMQ-Queues-DC382D?style=flat-square&logo=redis&logoColor=white" alt="Redis + BullMQ" />
  <img src="https://img.shields.io/badge/Docker%20%26%20Helm%2FK8s-Production%20Ready-2496ED?style=flat-square&logo=kubernetes&logoColor=white" alt="Docker and Kubernetes" />
</p>

> [!IMPORTANT]
> **Commercial Source-Code Licensing & IP Buyout Available**
>
> This repository is **source-available for evaluation and technical review only** (see [LICENSE](./LICENSE)).
> **The complete Triad platform source code, infrastructure charts, and commercial rights are available for purchase** under White-Label Commercial, Enterprise Private Deployment, or Full Platform Buyout & IP Transfer agreements.
>
> See **[COMMERCIAL_LICENSE.md](./COMMERCIAL_LICENSE.md)** or jump to **[Commercial Licensing](#commercial-licensing)** · Direct inquiries: **[adamvsk.b@gmail.com](mailto:adamvsk.b@gmail.com?subject=Triad%20Commercial%20License%20Inquiry)**

---

## Overview

**Triad** enables businesses to build, host, and embed interactive **3D and Augmented Reality (AR) product configurators** without writing custom Three.js code per product.

Tenants sign up to a multi-tenant workspace, upload `.glb` 3D models, visually bind dimensions, materials, visibility, and modular layouts to UI controls in a browser-based studio, define pricing formulas, and publish their configurator via a **1-line embed (`<iframe>` / `embed.js`)** or a **custom domain with automated DNS verification and TLS**. End customers configure products in real time and submit quote requests backed by **tamper-proof server-side pricing**, immutable configuration snapshots, branded PDFs, and CRM webhooks.

### Core Capabilities

- **Visual No-Code 3D Configurator Studio (`@triad/editor-mvp` & `services/admin-ui`)**: Upload `.glb` models, inspect scene nodes, wire field-to-3D bindings visually or via React Flow graphs, configure conditional visibility rules, customize UI themes/modes, and test live pricing in real time.
- **Deterministic JSON DSL & Safe Evaluator (`@triad/config`)**: Canonical Zod-validated schema and JSONLogic-style expression evaluator (**zero `eval()`**) executing deterministic multi-stage 3D actions (`scaleByDimension`, `stretchGeometry`, `repeatModule`, `reflowLayout`, `moveWithAnchor`, `transform`, `setColor`, `setVisibility`).
- **Embeddable 3D / AR Runtime (`services/preview-ui`)**: Lightweight React Three Fiber storefront runtime supporting standalone custom domains, `public/embed.js` iframe host SDK with `postMessage` events, and mobile AR via iOS Quick Look (`.usdz`) and Android WebXR / Scene Viewer.
- **Server-Authoritative Pricing & Immutable Quotes (`services/api`)**: Shared pricing engine computes instant client estimates while the NestJS API validates constraints and computes authoritative totals server-side, persisting immutable `configSnapshot` and `fieldsSnapshot` records, generating branded PDFs, and delivering HMAC-signed (`whsec_*`) webhooks with retries.
- **Multi-Tenant Isolation & Enterprise Security**: Host-header domain routing, Argon2 password hashing, RS256 JWT rotation with refresh-token reuse detection, CSRF double-submit protection, TOTP MFA (AES-encrypted secrets + backup codes), OIDC Enterprise SSO, role-based access control (`OWNER`, `ADMIN`, `MEMBER`, `BILLING`), scoped API keys, Redis-backed rate limiting, Cloudflare Turnstile, and audit logging.
- **Async Asset & Document Pipeline (`services/worker`)**: Headless BullMQ workers process glTF optimization, thumbnail generation, USDZ conversion, and quote PDF generation against S3/MinIO object storage, exposing `/health` and Prometheus `/metrics`.

---

## System Architecture

```mermaid
flowchart LR
  subgraph Clients["Client Applications (Browser & Storefront)"]
    AdminUI["Admin Studio SPA<br/>(services/admin-ui + @triad/editor-mvp)"]
    PreviewUI["Embeddable 3D/AR SPA<br/>(services/preview-ui + embed.js)"]
  end

  Edge["Nginx Reverse Proxy /<br/>Kubernetes Ingress"]

  subgraph Backend["Backend & Async Processing"]
    API["Multi-Tenant Core API<br/>(services/api · NestJS + @triad/config)"]
    Worker["Background Worker<br/>(services/worker · NestJS + BullMQ)"]
  end

  subgraph Data["Data, Queues & Object Storage"]
    PG[("PostgreSQL<br/>(Prisma ORM)")]
    Redis[("Redis<br/>(BullMQ + Rate Limits)")]
    S3[("S3 / MinIO<br/>(GLB, USDZ, Thumbnails, PDFs)")]
  end

  subgraph Integrations["External Integrations"]
    Stripe["Stripe Billing"]
    K8sTLS["cert-manager TLS &<br/>DNS Verification"]
    OIDC["Enterprise OIDC SSO /<br/>SMTP / Tenant Webhooks"]
  end

  AdminUI --> Edge
  PreviewUI --> Edge
  Edge --> API
  API --> PG
  API --> Redis
  API --> S3
  Redis --> Worker
  Worker --> PG
  Worker --> S3
  API --> Stripe
  API --> K8sTLS
  API --> OIDC
```

### Technical Highlights

1. **Shared Client/Server DSL (`@triad/config`)** — Configuration schemas, expression evaluation, 3D binding logic, and pricing calculations live in one Zod-typed workspace package consumed by the Admin Studio, Preview SPA, Core API, and Worker, eliminating drift between client previews and server quote verification.
2. **Host-Isolated Multi-Tenancy** — Incoming requests are resolved by verified hostname (`HostTenantMiddleware`), enforcing strict `organizationId` scoping across configs, S3 asset keys, leads, quotes, analytics events, and audit trails.
3. **Production-Grade Auth & Cryptography** — RS256 asymmetric JWT signing (`jwt-keys.util.ts`), rotating `HttpOnly` refresh cookies with theft/reuse revocation, double-submit CSRF headers, AES-encrypted MFA & OIDC secrets (`@triad/utils`), and HMAC-hashed API keys.
4. **Cloud-Native Packaging (`infra/` & `.github/workflows/ci.yml`)** — Multi-stage non-root Dockerfiles for all services, a complete `docker-compose.yml` stack, a production Kubernetes Helm chart (`HPA`, `PDB`, least-privilege `cert-manager` RBAC, pre-upgrade Prisma migration hook), and automated CI/CD checks.

---

## Monorepo Structure

| Path | Package / Service | Description | Docs |
| :--- | :--- | :--- | :--- |
| `packages/config` | `@triad/config` | Zod DSL schema, safe expression evaluator, multi-stage `BindingEngine`, `PricingEngine` | [README](packages/config/README.md) · [DSL Docs](packages/config/CONFIG_DOCS.md) |
| `packages/editor-mvp` | `@triad/editor-mvp` | Visual no-code 3D configurator studio (R3F viewport, React Flow bindings, inspector) | [README](packages/editor-mvp/README.md) |
| `packages/utils` | `@triad/utils` | Shared HMAC token hashing and symmetric encryption helpers | — |
| `services/api` | `@triad/api` | NestJS + Prisma Core REST API (auth, orgs, configs, assets, domains, quotes, billing, SSO) | [README](services/api/README.md) · [Auth Docs](services/api/src/modules/auth/README.md) |
| `services/admin-ui` | `@triad/admin` | Multi-tenant Admin Studio SPA, licensing landing page, and billing/domain dashboards | [README](services/admin-ui/README.md) |
| `services/preview-ui` | `preview-ui` | Customer-facing 3D/AR configurator SPA, `embed.js` SDK, and quote submission flow | [README](services/preview-ui/README.md) |
| `services/worker` | `@saas/worker` | Headless BullMQ worker for glTF optimization, thumbnails, USDZ export, and quote PDFs | [README](services/worker/README.md) |
| `infra/` | — | `docker-compose.yml`, Nginx configs, `cert-manager` issuers, and production Helm chart | [K8s Guide](infra/k8s/README.md) |
| `.github/workflows/ci.yml` | — | CI/CD pipeline: Prisma validate, workspace build, Jest suites, Helm lint, Docker builds | [Workflow](.github/workflows/ci.yml) |

---

## Quick Start (Local Evaluation)

### Prerequisites

- **Node.js** `>= 22`
- **pnpm** `>= 10` (`corepack enable` or `npm install -g pnpm`)
- **Docker** & **Docker Compose**
- **OpenSSL** (to generate local RS256 JWT keys)

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/adamvasik/triad.git
cd triad
pnpm install
```

### 2. Configure Local Environment & RS256 Keys

Copy the `.env.example` templates into `.env.local` for each service (all `.env.local` and `keys/` files are gitignored):

```bash
cp services/api/.env.example services/api/.env.local
cp services/worker/.env.example services/worker/.env.local
cp services/admin-ui/.env.example services/admin-ui/.env.local
cp services/preview-ui/.env.example services/preview-ui/.env.local
```

Generate a local RS256 key pair for API JWT signing:

```bash
mkdir -p services/api/keys
openssl genpkey -algorithm RSA -out services/api/keys/jwt-private.pem -pkeyopt rsa_keygen_bits:2048
openssl rsa -pubout -in services/api/keys/jwt-private.pem -out services/api/keys/jwt-public.pem
```

Add the key paths to `services/api/.env.local`:

```env
JWT_PRIVATE_KEY_PATH=./keys/jwt-private.pem
JWT_PUBLIC_KEY_PATH=./keys/jwt-public.pem
```

### 3A. Run the Full Stack with Docker Compose

```bash
pnpm run docker:up
```

Once Postgres is healthy, apply Prisma migrations and seed the demo organization & pergola configurator:

```bash
pnpm --filter @triad/api exec prisma migrate deploy
pnpm --filter @triad/api exec ts-node prisma/seed.ts
```

### 3B. Run Services Locally in Watch Mode (Alternative)

Start infrastructure dependencies (PostgreSQL on `:5435`, Redis on `:6379`, MinIO on `:9000` / `:9001`):

```bash
docker compose -f infra/docker-compose.yml up -d postgres redis minio
```

Run migrations, seed data, build shared packages, and launch the services:

```bash
pnpm --filter @triad/api exec prisma migrate deploy
pnpm --filter @triad/api exec ts-node prisma/seed.ts
pnpm run build:packages

pnpm run dev:api
pnpm run dev:worker
pnpm run dev:admin
pnpm run dev:preview
```

### Local URLs & Demo Credentials

| Surface | URL | Notes |
| :--- | :--- | :--- |
| **Admin Studio & Landing** | `http://localhost:3000` | Sign in with seeded account: `demo@triad.dev` / `Password123!` |
| **3D Preview Configurator** | `http://localhost:3001/?demo=true` | Interactive standalone pergola demo |
| **Core REST API** | `http://localhost:4000/health` | Healthcheck & versioned API routes (`/v1/...`) |
| **Worker Health & Metrics** | `http://localhost:9091/health` | BullMQ worker health & Prometheus `/metrics` |
| **MinIO S3 Console** | `http://localhost:9001` | Local object storage (`minio` / `minio123`) |

---

## Build & Test Suite

Build all shared packages (`@triad/config`, `@triad/utils`) and all services (`api`, `worker`, `admin-ui`, `preview-ui`):

```bash
pnpm run build
```

Run the automated Jest test suite across all six workspaces:

```bash
pnpm test
```

The workspace test suite covers:
- **`@triad/config`** — 11 test suites (48 tests): schema validation, safe expression evaluator, 3D binding actions, pergola integration, and pricing engine.
- **`@triad/editor-mvp`** — 7 active test suites (27 tests; 2 optional browser/WebGL suites skipped in headless Jest): field editor, binding editor, config state, transforms, repeat modules, and pricing integration.
- **`@triad/api`** — 22 test suites (93 tests): auth/MFA, multi-tenant host isolation, configs, assets, domains/TLS, quotes/webhooks, billing, SSO, security filters, and rate limiting.
- **`@triad/admin`** — 3 test suites (11 tests): auth context, account setup, and landing/licensing flows.
- **`preview-ui`** — 5 test suites (9 tests): URL state, R3F scene adapter, AR modal, quote modal, and error boundary.
- **`@saas/worker`** — 3 test suites (9 tests): asset processing and thumbnail generation jobs.

---

## Commercial Licensing

Triad is available for **full commercial source-code licensing and IP acquisition**—ideal for founders launching a 3D configurator SaaS, agencies serving e-commerce/manufacturing clients, or product teams acquiring a turnkey platform without building from scratch.

| Tier | What You Get | Rights |
| :--- | :--- | :--- |
| **White-Label Commercial License** | Complete monorepo source code, Docker & Helm/K8s charts, Stripe billing, custom domain TLS, and visual studio | Operate as your own multi-tenant SaaS for **unlimited tenants** with **zero per-tenant royalties** |
| **Enterprise Private Deployment** | Full source code + infrastructure templates tailored for internal multi-brand or dealer-network self-hosting | Internal commercial deployment across product lines with custom ERP/CRM/SSO integration |
| **Full Platform Buyout & IP Transfer** | Exclusive source ownership and intellectual property transfer + architecture walkthrough & handover | Full IP ownership and unrestricted commercial rights |

### Inquire About a License

- **Email:** **[adamvsk.b@gmail.com](mailto:adamvsk.b@gmail.com?subject=Triad%20Commercial%20License%20Inquiry)**
- **Commercial Terms Overview:** [COMMERCIAL_LICENSE.md](./COMMERCIAL_LICENSE.md)
- **GitHub Inquiry Form:** [Open a Commercial Licensing Inquiry](../../issues/new?template=commercial-inquiry.yml)

---

## License, Security & Author

- **Evaluation License:** View, clone, build, and run locally for non-commercial evaluation and technical/hiring review only. See **[LICENSE](./LICENSE)** for full terms.
- **Security Policy:** Please report security vulnerabilities privately as described in **[SECURITY.md](./SECURITY.md)**.
- **Author:** **Adam Vasik** — [adamvsk.b@gmail.com](mailto:adamvsk.b@gmail.com)
