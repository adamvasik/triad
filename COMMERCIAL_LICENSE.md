# Commercial Licensing & Source-Code Acquisition

**Triad** is a turnkey, multi-tenant 3D Product Configurator SaaS platform built with TypeScript, React 19, React Three Fiber, NestJS, Prisma, PostgreSQL, Redis/BullMQ, Docker, and Kubernetes/Helm.

While this repository is published as **source-available for evaluation and technical review** (see [LICENSE](./LICENSE)), **commercial licenses and full intellectual property buyouts are available for purchase**.

> **Direct Licensing Contact:** **Adam Vasik** — [adamvsk.b@gmail.com](mailto:adamvsk.b@gmail.com?subject=Triad%20Commercial%20License%20Inquiry)

---

## Licensing Options

| Option | Description | Ideal For | Pricing |
| :--- | :--- | :--- | :--- |
| **1. White-Label Commercial License** | Operate Triad under your own brand, domain, and pricing model as a multi-tenant SaaS with full source access, unlimited tenants, and zero per-tenant royalties. | SaaS founders, digital agencies, and industry-vertical platforms | Quoted per inquiry |
| **2. Enterprise Private Deployment** | Self-host Triad internally across multiple product lines, brands, or dealer networks with custom ERP/CRM/SSO integrations and dedicated cloud infrastructure. | Manufacturers, retail groups, and multi-brand enterprises | Quoted per inquiry |
| **3. Full Platform Buyout & IP Transfer** | Acquire full source-code ownership and exclusive intellectual property rights to the platform, infrastructure templates, and engineering handover. | Strategic product teams, SaaS operators, and M&A buyers | Quoted per inquiry |

---

## What Is Included

Every commercial license includes the complete production codebase and infrastructure assets:

- **Full TypeScript Monorepo**
  - `@triad/config` — Canonical Zod DSL schema, safe JSONLogic-style expression evaluator (zero `eval()`), deterministic multi-stage 3D `BindingEngine`, and shared `PricingEngine`.
  - `@triad/editor-mvp` — Visual no-code 3D configurator studio (React Three Fiber viewport, React Flow binding graph, live scene inspector, field/condition/style editors).
  - `@triad/utils` — Shared cryptographic hashing and encryption utilities.
  - `services/api` — Multi-tenant NestJS + Prisma Core REST API (RS256 JWT rotation, TOTP MFA, OIDC SSO, RBAC, Stripe billing, custom domain verification + `cert-manager` TLS, authoritative pricing, PDF quote generation, HMAC webhooks, audit logs).
  - `services/admin-ui` — Multi-tenant Admin Studio SPA and commercial landing page.
  - `services/preview-ui` — Embeddable public 3D/AR configurator SPA with `embed.js` iframe SDK and iOS USDZ / WebXR AR support.
  - `services/worker` — Headless BullMQ/Redis worker for glTF optimization, thumbnail rendering, USDZ export, and quote PDF generation.
- **Production Infrastructure & CI/CD**
  - Multi-stage, non-root Dockerfiles for every service and `infra/docker-compose.yml` for local orchestration.
  - Kubernetes Helm chart (`infra/charts/triad/`) with HPA, PDB, RBAC, pre-upgrade Prisma migrations, and automated TLS via `cert-manager`.
  - GitHub Actions CI/CD workflow (`.github/workflows/ci.yml`).
- **Commercial Rights & Handover**
  - Zero per-tenant or per-seat royalties.
  - Clean codebase walkthrough, deployment guidance, and engineering handover (scope agreed per contract).

---

## How to Request Terms

Send an email to **[adamvsk.b@gmail.com](mailto:adamvsk.b@gmail.com?subject=Triad%20Commercial%20License%20Inquiry)** or open a [Commercial Licensing Inquiry](../../issues/new?template=commercial-inquiry.yml) with:

1. **Your Name, Role & Company**
2. **Preferred Licensing Model** (White-Label Commercial, Enterprise Private Deployment, or Full Buyout & IP Transfer)
3. **Intended Use Case & Target Timeline**
4. **Any Custom Integration or Handover Requirements** (e.g., ERP/CRM connectors, custom 3D pipeline features, dedicated onboarding)
