# Triad Embedded 3D / AR Preview Runtime (`preview-ui`)

Lightweight, customer-facing React 19 + Three.js (`@react-three/fiber`) SPA that renders published Triad 3D product configurators on custom tenant domains or inside third-party storefronts via iframe embedding.

---

## Key Capabilities

- **Standalone & Host-Mapped Modes** — Resolves published configurators by custom domain (`HostTenantMiddleware`), `?configId=...`, or standalone `?demo=true` mode using the bundled pergola demo.
- **Safe DSL Runtime (`@triad/config`)** — Interprets fields, conditional visibility, multi-stage 3D bindings, and real-time client price estimates without dynamic `eval()`.
- **Iframe Embed SDK (`public/embed.js`)** — Drop-in script (`window.TriadEmbed.mount(...)`) with automatic height resizing, URL state sync, and typed `postMessage` events (`triad:ready`, `triad:priceChange`, `triad:addToCart`, `triad:quoteCreated`, `triad:state`) plus host commands (`setFields`, `setLocale`, `reset`, `getState`).
- **Quote Submission & Mobile AR (`ArModal`, `QuoteModal`)** — Submits customer configurations for server-authoritative quote generation (with optional Cloudflare Turnstile verification) and launches mobile AR via iOS Quick Look (`.usdz`) or WebXR / Android Scene Viewer.

---

## Embedding Example

```html
<div id="triad-configurator"></div>
<script src="https://preview.your-domain.com/embed.js"></script>
<script>
  const embed = window.TriadEmbed.mount('#triad-configurator', {
    baseUrl: 'https://preview.your-domain.com',
    configId: 'your-config-id',
    onPriceChange: (event) => console.log('Updated estimate:', event),
    onQuoteCreated: (event) => console.log('Quote created:', event),
  });
</script>
```

---

## Environment Variables

Copy `services/preview-ui/.env.example` to `services/preview-ui/.env.local`:

```env
# Optional Cloudflare Turnstile site key for public quote CAPTCHA protection
VITE_TURNSTILE_SITE_KEY=
```

---

## Commands

Run from the repository root:

```bash
# Start dev server (http://localhost:3001/?demo=true)
pnpm --filter preview-ui dev

# Type-check & production Vite build
pnpm --filter preview-ui build

# Run Jest unit tests
pnpm --filter preview-ui test
```

---

## License

Governed by the root [Triad Source-Available Evaluation License](../../LICENSE). Commercial licensing terms are available in [COMMERCIAL_LICENSE.md](../../COMMERCIAL_LICENSE.md).
