# Triad Core API (`@triad/api`)

Multi-tenant NestJS + Prisma REST API powering authentication, organizations, 3D configurator definitions, S3/MinIO asset pipelines, custom domain TLS provisioning, leads, server-authoritative quotes, Stripe billing, and enterprise OIDC SSO.

---

## Core Modules

- **Auth & Security (`src/modules/auth/`)** — Argon2 password hashing, RS256 JWT access tokens, rotating `HttpOnly` refresh tokens with reuse detection, CSRF double-submit cookies, TOTP MFA (AES-encrypted secrets), and scoped API keys. See [Auth Module Docs](src/modules/auth/README.md).
- **Organizations & RBAC (`src/modules/organization/`)** — Multi-tenant workspaces, member invitations, HMAC webhook secrets (`whsec_*`), and role-based guards (`OWNER`, `ADMIN`, `MEMBER`, `BILLING`).
- **Configs & Versioning (`src/modules/configs/`)** — Zod-validated 3D DSL configurations (`@triad/config`), draft/publish lifecycle, and immutable `ConfigVersion` history.
- **Assets & Storage (`src/modules/assets/`, `src/modules/storage/`)** — Presigned S3/MinIO uploads and derived artifact tracking (`GLB`, `USDZ`, thumbnails).
- **Domains & TLS (`src/modules/domains/`)** — DNS TXT/CNAME verification and automated Kubernetes `cert-manager` `Certificate` reconciliation (`HostTenantMiddleware` prevents host-header spoofing).
- **Leads, Authoritative Quotes & Public Embeds (`src/modules/leads/`, `src/modules/quotes/`, `src/modules/public/`)** — Server-side pricing computation via `@triad/config`, immutable `configSnapshot`/`fieldsSnapshot` persistence, PDF generation queuing, webhook delivery, and Cloudflare Turnstile bot protection.
- **Billing, SSO, Analytics & Audit (`src/modules/billing/`, `src/modules/sso/`, `src/modules/analytics/`, `src/modules/audit/`)** — Stripe subscriptions & idempotent webhooks, OIDC SSO connections, funnel telemetry, and tenant audit trails.

---

## Local Setup

1. **Install dependencies** from the monorepo root:
   ```bash
   pnpm install
   ```

2. **Configure environment variables**:
   ```bash
   cp services/api/.env.example services/api/.env.local
   ```

3. **Generate RS256 JWT keys** (stored under `services/api/keys/`, which is gitignored):
   ```bash
   mkdir -p services/api/keys
   openssl genpkey -algorithm RSA -out services/api/keys/jwt-private.pem -pkeyopt rsa_keygen_bits:2048
   openssl rsa -pubout -in services/api/keys/jwt-private.pem -out services/api/keys/jwt-public.pem
   ```
   Set in `services/api/.env.local`:
   ```env
   JWT_PRIVATE_KEY_PATH=./keys/jwt-private.pem
   JWT_PUBLIC_KEY_PATH=./keys/jwt-public.pem
   ```

4. **Start backing services** (PostgreSQL, Redis, MinIO):
   ```bash
   docker compose -f infra/docker-compose.yml up -d postgres redis minio
   ```
   > **Docker Hub Rate-Limit Tip:** If you hit Docker Hub pull rate limits locally, you can temporarily swap base images in `infra/docker-compose.yml` to public mirrors (`public.ecr.aws/docker/library/postgres:15-alpine`, `public.ecr.aws/docker/library/redis:7-alpine`, `quay.io/minio/minio`, `public.ecr.aws/docker/library/nginx:1.25-alpine`).

5. **Run Prisma migrations and seed demo data**:
   ```bash
   pnpm --filter @triad/api exec prisma migrate deploy
   pnpm --filter @triad/api exec ts-node prisma/seed.ts
   ```

---

## Commands

Run from the repository root:

```bash
# Build shared workspace packages first if not already built
pnpm run build:packages

# Start API in watch mode (http://localhost:4000)
pnpm --filter @triad/api start:dev

# Production build
pnpm --filter @triad/api build

# Unit tests
pnpm --filter @triad/api test

# End-to-end tests
pnpm --filter @triad/api test:e2e
```

---

## License

Governed by the root [Triad Source-Available Evaluation License](../../LICENSE). Commercial licensing terms are available in [COMMERCIAL_LICENSE.md](../../COMMERCIAL_LICENSE.md).
