# Triad Admin Studio (`@triad/admin`)

Multi-tenant React 19 + TypeScript + Tailwind CSS studio and commercial landing application for managing 3D product configurators, assets, pricing rules, custom domains, leads, quotes, billing, and organization settings.

---

## Key Features

- **Commercial Landing & Interactive Preview (`src/pages/HomePage.tsx`)** — Showcases platform capabilities, embeds an interactive 3D pergola configurator preview, and provides a pre-filled licensing inquiry brief builder.
- **Visual 3D Configurator Studio (`src/pages/EditorPage.tsx`)** — Integrates `@triad/editor-mvp` so tenants can upload `.glb` assets, inspect 3D scene nodes, visually bind fields to 3D actions, and test live pricing.
- **Tenant Operations Dashboard** — Dedicated views for Assets (`AssetsPage`), Leads (`LeadsPage`), Quotes (`QuotesPage`), Pricing Settings (`PricingSettingsPage`), Billing (`BillingPage`), and Account / Webhook / API Key / OIDC SSO Settings (`AccountSettingsPage`).

---

## Authentication Architecture

This application uses a token-based authentication system with an in-memory access token and an `HttpOnly` refresh token cookie:

1. **Sign-in / Sign-up** — Credentials are submitted to `@triad/api`.
2. **Token Issuance** — The API returns a short-lived RS256 access token and sets `HttpOnly` refresh token and CSRF cookies.
3. **In-Memory Storage** — The access token is kept strictly in memory inside `src/api/apiClient.ts` (never stored in `localStorage` or `sessionStorage`).
4. **Authenticated Requests** — `apiClient` injects the `Authorization: Bearer` header automatically.
5. **Single-Flight Token Refresh** — On `401 Unauthorized`, concurrent failed requests queue behind a single refresh call (`X-CSRF-Token` double-submit) and retry once a fresh access token is issued.
6. **Session Restoration & Sign-out** — On startup, the app attempts session restoration via the refresh endpoint; signing out clears the in-memory token and revokes the server session.

---

## Environment Variables

Copy `services/admin-ui/.env.example` to `services/admin-ui/.env.local`:

```env
VITE_PREVIEW_ORIGIN=http://localhost:3001
VITE_LICENSING_EMAIL=adamvsk.b@gmail.com
```

---

## Commands

Run from the repository root:

```bash
# Start dev server (http://localhost:3000)
pnpm --filter @triad/admin dev

# Type-check & production Vite build
pnpm --filter @triad/admin build

# Run Jest unit tests
pnpm --filter @triad/admin test
```

---

## License

Governed by the root [Triad Source-Available Evaluation License](../../LICENSE). Commercial licensing terms are available in [COMMERCIAL_LICENSE.md](../../COMMERCIAL_LICENSE.md).
