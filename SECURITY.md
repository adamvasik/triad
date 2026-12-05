# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **Triad**, please report it **privately** rather than opening a public GitHub issue or pull request.

- **Contact:** **Adam Vasik** — [adamvsk.b@gmail.com](mailto:adamvsk.b@gmail.com?subject=Triad%20Security%20Vulnerability%20Report)
- **What to Include:**
  - Affected service or package (`services/api`, `services/admin-ui`, `services/preview-ui`, `services/worker`, `packages/*`, or `infra/*`)
  - Clear steps to reproduce or a minimal proof of concept
  - Potential security impact (e.g., cross-tenant access, auth bypass, XSS, injection)

You can expect an initial acknowledgment within **48 hours** and regular updates while the issue is investigated and resolved.

---

## Built-In Platform Security Controls

Triad is engineered with defense-in-depth for multi-tenant SaaS deployments:

- **No Dynamic Code Execution:** Product configurations and pricing formulas are validated via Zod schemas and executed through a constrained JSONLogic-style evaluator (`@triad/config`) with zero `eval()`.
- **Multi-Tenant Isolation:** Verified custom domains are resolved authoritatively via `HostTenantMiddleware`, and all database queries and S3 object keys are scoped by `organizationId`.
- **Authentication & Session Protection:** Argon2 password hashing, RS256 asymmetric JWTs, rotating `HttpOnly` refresh cookies with reuse detection, double-submit CSRF protection, TOTP MFA with AES-encrypted secrets, and scoped API keys.
- **Server-Authoritative Pricing & Snapshots:** Client-side price displays are strictly estimates; all quote totals are recomputed server-side and stored with immutable configuration and field snapshots.
- **Abuse & Transport Hardening:** Helmet security headers, Redis-backed rate limiting, optional Cloudflare Turnstile verification on public quote endpoints, and non-root Docker/Kubernetes runtime containers.
