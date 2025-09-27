# 🌟 SaaS Overview — 3D Configurator Platform

**What it is:**
Our SaaS is a platform that allows businesses to provide interactive **3D configurators** for their products. These configurators let end customers customize products in real time — changing colors, materials, dimensions, and even structural options — all directly in the browser or in augmented reality (AR).

The platform is **multi-tenant** and fully automated. Businesses don’t need to write code; they upload their assets, configure fields and pricing, and the system generates a live configurator that can be embedded on their own domain.

---

## 1️⃣ How Businesses Use It

1. **Sign Up & Create an Organization**

   * A business registers and sets up an organization in the platform.
   * They start a trial by creating their first configurator.

2. **Configurator Setup**

   * Businesses choose a **configurator template** (prebuilt layout for a type of product).
   * They upload **3D models and textures**, and define which parts of the product are customizable (called **fields**).
   * Fields can control things like:

     * Color or material of a part.
     * Dimensions (width, height, length) that dynamically stretch or move parts of the model.
     * Visibility (show/hide components, e.g., walls or roofs).
     * Dependent options (certain fields appear only when another option is selected, e.g., textile roofs).
   * They can set **styles for the UI**, choose the display mode (stepper, scroll, wizard), and optionally enable AR.

3. **Preview**

   * The platform builds the 3D configurator automatically based on the uploaded models and the defined fields.
   * Businesses can interact with it in a preview mode, see changes, and verify that everything works.

4. **Go Live**

   * Once ready, businesses purchase a subscription.
   * They connect the configurator to their own **custom domain** by copying a DNS record into their provider.
   * The system automatically verifies the domain and provisions HTTPS certificates.
   * Visitors can now access the configurator directly on the business’s domain.

---

## 2️⃣ How the Configurator Works for Customers

* **Interactive 3D Experience**

  * Uses WebGL via **React + react-three/fiber**.
  * Dynamically loads assets and applies customizations in real time.
  * Fields update the 3D model based on predefined **bindings** (e.g., changing a roof material swaps the visible mesh, scaling a beam stretches it along the axis, showing or hiding walls).
  * Price can update in real time, showing the estimated cost as options are selected.

* **Quote Generation**

  * When a visitor is ready, they click **“Generate a Quote”**.
  * The system captures the exact configuration, computes the **authoritative price** based on the business’s pricing rules, and creates a **lead** for the business.
  * A PDF or digital snapshot of the quote can be sent or downloaded.

* **AR Support (Optional)**

  * On compatible devices, visitors can view products in AR.
  * iOS → Quick Look with USDZ models.
  * Android → WebXR or Scene Viewer with glTF/GLB models.

---

## 3️⃣ Key Technical Principles

* **Configuration-Driven**

  * Every configurator is defined by a JSON config file, which declares:

    * UI style and layout.
    * Customizable fields and dependencies.
    * 3D asset references.
    * Pricing rules and formulas.
  * The frontend interprets this config to build the entire UI and 3D scene automatically.

* **Multi-Tenant & Secure**

  * Each organization’s data and assets are isolated.
  * Requests are mapped by domain → organization → configurator.
  * The system validates fields, pricing, and assets to prevent cross-tenant access or manipulation.

* **Asset Pipeline**

  * Uploaded 3D models (glTF) are optimized for the web (compressed, LODs, textures).
  * USDZ conversion for iOS AR.
  * Thumbnails and preview images are generated automatically.

* **Server-Side Authoritative Pricing**

  * Pricing is always computed server-side using safe evaluation of rules.
  * The frontend may display an estimate, but the server confirms the final quote to prevent tampering.

* **Dynamic Middleware**

  * When a visitor accesses a configurator:

    * The backend determines which configurator to serve based on the request domain.
    * Config and assets are fetched dynamically and served efficiently.
    * Security checks prevent accessing any other organization’s data.

---

## 4️⃣ Summary of the Flow

| Step | Description                                                        |
| ---- | ------------------------------------------------------------------ |
| 1    | Business signs up and creates an organization                      |
| 2    | Upload 3D models, define customizable fields, style UI             |
| 3    | Preview configurator in browser                                    |
| 4    | Subscribe and connect custom domain                                |
| 5    | Customers visit configurator → interact with 3D model              |
| 6    | Customers generate quote → lead + price created in platform        |
| 7    | Optional AR viewing on mobile devices                              |
| 8    | Business receives leads, sees pricing breakdowns, downloads quotes |

---

### Key Benefits for Businesses

* No coding required — fully SaaS and automated.
* Fast setup and preview of 3D configurators.
* Dynamic, secure, and multi-tenant.
* Real-time pricing and quote generation.
* Optional AR support for immersive experience.
* Hosted on the company’s domain for brand consistency.



# High-level plan

We want a **secure, multi-tenant, config-driven 3D configurator SaaS** where each customer uploads a config + assets and we dynamically build an interactive React + three.js app from that config. They can preview, buy a subscription, attach a custom domain, receive leads and quotes. This document tells a coding agent exactly how to reimplement that end-to-end — architecture, data models, runtime, security, performance, dev process, and concrete implementation details (including code sketches and config examples).

Let's break this into:

1. System architecture & data model (high level + tables)
2. Asset pipeline & runtime optimizations
3. Config format (DSL/JSON) + binding model (how fields map to 3D)
4. Client runtime (React + r3f) — state, binding engine, 3D behaviors
5. Server & middleware — routing by domain, validation, pricing, leads, domain/DNS verification, TLS
6. Security, multitenancy, and validation rules
7. Performance, scaling & compute heavy tasks
8. Developer workflow, testing, CI/CD, monitoring
9. Concrete examples: sample config JSON for a pergola, sample interpreter pseudocode, pricing verification pseudocode
10. Priorities and migration tips / tradeoffs

---

# 1 — Overall architecture (textual diagram)

Clients (browser/mobile)
↕ HTTPS (CDN/Edge)
Edge Layer (CDN, optional Lambda\@Edge) — static SPA + cached config.json & assets
↕ API Gateway / Load Balancer
Backend:

* API services (Auth, Organizations, Configs, Assets, Pricing, Leads/Quotes) — Node.js / TypeScript (NestJS/Express).
* Worker cluster (Kubernetes, ECS) for heavy tasks: render thumbnails, parametric model generation, glTF conversions to USDZ, compressions. Jobs via queue (SQS / RabbitMQ).
* Storage: S3 (glTF, textures, USDZ, thumbnails), CDN in front.
* DB: PostgreSQL (tenant data), Redis (cache, locks), Elasticsearch (search/analytics optional).
* Certificate manager (cert-manager on k8s or ACME service), DNS verification service.

Admin UIs:

* Org Studio (config editor, asset upload, pricing editor) — React app
* Internal Dashboard (leads, subscriptions, invoices)

Embed/Delivery:

* Customers connect via custom domain (CNAME/CNAME or ALIAS) → we verify DNS and provision certificate → incoming Host header routes to tenant config.

---

# 2 — Data model (essential tables/entities)

Relational (Postgres) entities (simplified):

* `organizations` (id, name, owner\_user\_id, stripe\_customer\_id, created\_at, billing\_plan, status, tenant\_key)
* `users` (id, org\_id, email, role, password\_hash, last\_login)
* `configs` (id, org\_id, name, slug, version, json\_blob, preview\_public, created\_at, updated\_at) — json\_blob = canonical config file
* `assets` (id, org\_id, filename, type (glb/texture/usdz), url, metadata(json), status, uploaded\_at)
* `domains` (id, org\_id, domain\_name, verification\_status, verification\_token, tls\_status, created\_at)
* `leads` (id, org\_id, customer\_info(json), configurator\_snapshot(json), quote\_id, created\_at)
* `quotes` (id, org\_id, lead\_id, line\_items(json), total\_price\_cents, currency, status, created\_at)
* `pricing_rules` (id, org\_id, config\_id, rules\_json) — used for server-side price calculation
* `jobs` (id, type, payload, status, result\_url)

Important: store snapshots of config used to compute each quote (`config_snapshot`) to preserve audit trail for pricing.

---

# 3 — Asset pipeline & best formats

**Canonical formats**

* Use **glTF / .glb** for runtime 3D models. Advantages: efficient, metadata, node names.
* Use **USDZ** for iOS Quick Look & AR if AR support required.
* Use **draco compression** and **KTX2/Basis Universal** for compressed textures.
* Precompute LODs and use instancing for repeated geometry.

**Asset processing (on upload)**

* Validate glTF: node names present (anchors), geometry bounds, texture sizes.
* Run glTF-Transform pipeline: compress (draco), re-encode textures (KTX2), generate LODs, bake AO & lightmaps if needed.
* Produce derivatives: `.glb` optimized for web, `.usdz` for iOS, thumbnail PNG, low-res preview.
* Store originals + processed assets in S3; CDN these.

**Tools**

* glTF-Transform, `gltf-pipeline`, Meshopt, Draco encoder, BasisU/KTX2, `usd_from_gltf` tool for USDZ conversion, `three` headless for server renders if needed.

---

# 4 — Config format (JSON DSL) — canonical design

A single canonical JSON config drives UI, 3D bindings, pricing rules and styles. The coding agent should treat this as the source of truth.

Top-level shape (example keys):

```json
{
  "meta": { "id": "pergola_v1", "name": "Pergola", "version": "1.0" },
  "style": { /* UI style — colors, layout, logo, mode (stepper, scroll) */ },
  "assets": [ /* list of asset objects with IDs and node maps */ ],
  "fields": [ /* array of fields that user can interact with */ ],
  "bindings": [ /* mapping of field changes to 3D actions */ ],
  "pricing": { /* pricing rules + currency */ },
  "modes": { /* UI modes: stepper, wizard, AR, compact */ },
  "features": { "show_price": true, "allow_quote": true }
}
```

Important substructures:

**asset**

```json
{
  "id": "pergola_base",
  "type": "glb",
  "url": "https://cdn/.../pergola_v1.glb",
  "rootNode": "PERGOLA_ROOT",
  "namedNodes": { "beam_left": "Beam_left", "roof_textile": "Roof_Textile" } // node names inside glTF
}
```

**field**

* `id`, `type` (`number`, `enum`, `color`, `boolean`, `texture`, `dimension`), `label`, `default`, `constraints`, `ui` (slider/stepper/selector), `visibility_rule` (expression), `depends_on` (field ids)
* `price_modifier` referencing pricing rules

Example:

```json
{
  "id":"width",
  "type":"number",
  "label":"Width (m)",
  "unit":"m",
  "default":3.0,
  "min":1.0,
  "max":8.0,
  "step":0.1,
  "price_modifier": { "type":"per_meter", "value_cents":20000 }
}
```

**binding** — the key to map fields to the 3D scene. The runtime will interpret bindings. Avoid arbitrary JS in configs — use a small secure expression language (see below).

Example binding object types:

* `setVisibility` — show/hide nodes
* `setMaterial` — swap material or texture
* `setTransform` — translate/scale/rotate nodes or groups
* `setMorphTarget` — set morph target weight
* `setUniform` — set shader uniform
* `spawnInstance` — create/destroy repeated modules

Example:

```json
{
  "field_id":"roofType",
  "when": { "equals": "textile" },
  "actions": [
    { "type":"setVisibility", "target":["roof_textile"], "value":true },
    { "type":"setVisibility", "target":["roof_glass"], "value":false },
    { "type":"emit", "event":"showMaterialField", "payload":{"material_field":"textileMaterial"} }
  ]
}
```

**pricing**

* Support `base_price`, `per_unit` multipliers, `option` modifiers (fixed or percentage), `formula` using expression language (safe).
* Always compute server-side authoritative price using the pricing JSON.

---

# 5 — Expression/Rules engine (safety & capabilities)

**Important security rule:** **Never evaluate raw JS from tenant config in the browser/server.** Use a safe expression language (e.g., \[JSONLogic], JEXL with restricted functions, or a small custom evaluator).

Capabilities needed:

* Basic arithmetic, min/max, conditional (`if`), unit conversion.
* Access to fields via `fields.width`, `fields.roofType`.
* No I/O, no eval, no access to global objects.

Use JSONLogic or a small custom interpreter — implement in both client and server (same library) so UI preview and server-side pricing/validation produce same results.

---

# 6 — Client runtime architecture (React + react-three/fiber)

**Tech stack**

* React + TypeScript
* react-three/fiber (r3f)
* @react-three/drei utilities (useGLTF, Environment, ContactShadows)
* state: **Zustand** (lightweight) or Jotai/Recoil (Zustand recommended)
* animation: react-spring/three for smooth transitions when toggles/scale change
* bundler: Vite / Webpack with code splitting
* use Suspense for asset loads

**Main parts**

1. **ConfiguratorApp** — loads config, assets. Provides global `ConfiguratorStore`.
2. **SceneManager** — wraps `<Canvas>` and manages cameras, lighting, env map, shadow settings. Use `frameloop="demand"` (only render on changes) to save CPU.
3. **ModelLoader** — loads GLTFs with `useGLTF`, attaches metadata and stores node refs (map node name -> object3D).
4. **BindingEngine** — interprets config `bindings` and applies changes to the scene graph. Must work declaratively (apply diff).
5. **UIRenderer** — builds UI based on `fields` and `style` (stepper/scroll). Emit onChange events into `ConfiguratorStore`.
6. **PricingPreview** — shows estimated price computed client-side with same JSONLogic but call server to validate when generating quote.
7. **QuoteButton** — creates quote via API; client only shows preview/estimate until server returns authoritative quote.

**State store design**

* `fields` (map fieldId -> value)
* `assetStates` (loaded, progress)
* `sceneRefs` (node name -> three.js Object3D)
* `uiMode` (step/scroll)
* `isDirty`, `lastSnapshotId`

**BindingEngine details**

* It subscribes to `fields` changes (or is called from setField).
* On change: locate affected bindings (bindings referencing fieldId) → evaluate `when` conditions → produce list of `actions` → apply actions via defined action handlers.
* Action handlers should be pure functions that mutate three.js nodes safely (e.g., `setVisibility`, `applyTransformWithAnchor`).

**Transforms & anchors**

* To support stretching/resizing and stable rotations, **require assets to expose named anchor nodes** (e.g., `anchor_left`, `anchor_right`). Bindings can specify which anchor to move/scale from.
* For scale/stretch: change scale on the base beam and reposition children, or rebuild geometry when parametric. Use `BufferGeometry.attributes.position` updates if you must change vertex positions.

**Recommended runtime approach for dimensions**

* **Prefer modular parametric pieces**: piecewise parts (center beam + extension pieces) where stretching adjusts count and positions of extension modules (fast, cheap).
* For continuous stretching, either:

  * Use a **stretchable mesh** authored with scalable transform origin (scale on axis), or
  * Use a **procedural geometry component** (in code) that alters `BufferGeometry` attributes — put heavy computation into WebWorker if large polygons.

**Rendering performance tricks**

* Use `frameloop="demand"` and only re-render on user interaction.
* Use `useEffect` for applying bindings rather than continuous `useFrame`.
* Use `InstancedMesh` for repeated identical pieces.
* Use compressed textures (KTX2) and draco glTFs.
* Dispose unused geometries and textures promptly.

---

# 7 — Server & middleware responsibilities

**Edge middleware mapping**

* On every incoming request (by Host header), middleware maps `Host` -> `domains` table -> `org_id` -> `active config`.
* Return pre-rendered HTML or static SPA that bootstraps with the config (or client fetches `/config.json`).

**Security: Resist host header spoofing**

* Enforce mapping by looking up canonical `domains` table (domain must be verified and `verification_status=verified`).
* Reject requests if host header does not match an existing domain or subdomain.

**APIs**

* `GET /api/org/:orgId/configs/:id` — returns config JSON (auth required for editing)
* `GET /:public-config-path/config.json` — public config for domain mapped tenant (no auth)
* `POST /api/quote` — submit requested snapshot for authoritative price & create lead (auth optional: visitor supplies contact)
* `POST /api/domains` — start domain verification flow (generate token)
* `GET /api/assets/:id` — secure asset URLs signed if necessary

**Quote generation flow**

1. Client POSTs `{ org_id, config_id, fields, customer_info }` to `/api/quote`.
2. Server re-evaluates the config and pricing rules using server-side expression engine, validates field values against constraints, calculates authoritative price and returns quote id + breakdown.
3. Server writes `leads`, `quotes`, triggers email/webhook to org's sales system.
4. Optionally render high-res thumbnail and attach to quote (worker job).

**Validation must be strict**

* Validate field ranges, enums, no injection of arbitrary assets.
* Ensure asset IDs referenced exist and belong to org.

**Domain verification & TLS**

* Generate a `verification_token` in `domains` and instruct customer to add a DNS TXT record or CNAME pointing to `tenant-verify.<our-domain>`.
* Poll DNS for verification or use webhook from DNS provider if available.
* After verification, provision TLS cert: use ACME (Let's Encrypt) via cert-manager or use edge CDN’s custom certificate feature (Cloudflare, Netlify, Vercel provide APIs).
* Automate renewals and monitor expiry.

---

# 8 — Security & multi-tenant isolation

**Major risks & mitigations**

* *Cross-tenant data leaks*: each API must include `org_id` checks; never trust client `org_id` without server-side token or mapping. Use tenant id from domain mapping + JWT for admin calls.
* *Malicious config injection*: sanitize uploaded config; allow only fields and bindings in the schema. Validate assets exist and are owned by org.
* *Execution of arbitrary scripts*: forbid raw JS in configs. Use JSONLogic / constrained expression evaluator for bindings/pricing.
* *XSS*: sanitize all strings before embedding into HTML. Use CSP headers. Avoid inline scripts when building HTML.
* *Host header attacks*: only accept Host headers that match verified domains (or configured internal hosts).
* *File uploads*: scan textures/meshes for malware (optional) and enforce size limits.
* *Rate limiting*: protect public endpoints to avoid DoS.

**Roles & permissions**

* `owner`, `admin`, `editor`, `viewer`. UI and API appearances and operations are restricted by role.

**Audit**

* Keep immutable snapshots for every quote (config + pricing\_rules + asset versions) to prove the pricing used when the quote was created.

---

# 9 — Pricing engine & server-side rules (authoritative)

**Design**

* Client shows an **estimated price** using local price rules for UX. The server recomputes price for any qty/quote and returns the authoritative price. Never trust client-submitted price.

**Price schema**

* Base price (cents)
* Per-dimension units (unit\_type, rate\_cents\_per\_unit)
* Option modifiers: `{ option_id: {type:'fixed'|'percent'|'per_unit', value:xxx } }`
* Discounts / taxes applied by org-level settings (optional)

**Server verification pseudocode**

```ts
function computePrice(config, fields, pricingRules) {
  // Validate fields (min/max/enum)
  validateFields(config.fields, fields);

  let total = pricingRules.base_price;
  for (rule of pricingRules.rules) {
    switch(rule.type) {
      case 'per_meter':
        total += Math.round(fields[rule.field_id] * rule.rate_cents);
        break;
      case 'option_fixed':
        if (fields[rule.field_id] === rule.value) total += rule.amount_cents;
        break;
      case 'formula':
        // evaluate safe expression using JSONLogic style
        total += evaluateExpression(rule.expression, { fields });
        break;
    }
  }
  total = applyTaxesAndFees(total, pricingRules);
  return total;
}
```

**Line items**

* For quoting, return line item breakdown to show transparency to orgs and buyers.

---

# 10 — Handling dimension changes & mesh updates — the nitty gritty

**Two strategies**:

1. **Author smart assets**: asset contains separate parts and anchors; runtime changes scale/position of parts and spawns extension modules. This is simplest and most performant.
2. **Procedural geometry at runtime**: for continuous complex geometry regenerate BufferGeometry and update attributes. For heavy shapes, run the generation in a WebWorker (and transfer via `postMessage` with transferable `ArrayBuffer`) or use WASM (Rust) for heavy math.

**Anchors and named nodes**

* Require model authors to place anchor nodes where transforms must be applied (e.g., `anchor_left`, `anchor_right`, `pivot_top`). Provide a short validator that checks anchor presence on asset upload.

**Applying transforms safely**

* Use local coordinate transforms and respect parent transforms.
* For scaling around an arbitrary pivot:

  * translate to pivot origin,
  * apply scale,
  * translate back.

**If many attached elements must move**

* Use a scene graph helper that performs batched transforms on all affected nodes and recalculates bounding boxes to maintain camera framing.

---

# 11 — AR support

**Two modes**

* **WebXR** (Android/Chrome & modern browsers) — enable WebXR session; build AR experience with `@react-three/xr`.
* **iOS Quick Look** — serve .usdz when user taps AR on Safari; generate `.usdz` on upload or on demand (worker). For Scene Viewer (Android), serve `.glb` and use intent.

**Pipeline**

* Convert canonical glTF to USDZ on asset pipeline.
* Ensure physical scale & anchor placement match AR expectations.
* For AR toggles, keep UI minimal and hide price overlays that obstruct camera.

---

# 12 — Caching & CDN strategies

* CDN cache processed assets (glb, ktx2, images). Serve config.json with short TTL but use ETag and cache invalidation on changes.
* Use versioned asset URLs: when asset updates, generate new URL (hash) to bust CDN automatically.
* Edge caching for public config JSON but keep it invalidated when org updates config — publish an update event to CDN invalidation service or use short TTL (e.g., 60s) depending on scale.

---

# 13 — Worker & compute heavy tasks

**Tasks to run in workers**

* Thumbnail generation: headless Three.js or headless Chromium to capture high resolution images for quotes.
* USDZ conversion + glTF optimizations.
* Parametric model generation (if you choose server-side parametric).
* Exporting quote PDFs with attached snapshot images.

**Scaling**

* Put heavy tasks into a queue (SQS/RabbitMQ). Have worker autoscale by pending job count. Consider GPUs if you do heavy server rendering for photorealistic images.

---

# 14 — Dev process, testing & QA

**Testing**

* Unit tests for parsing config and expression evaluator.
* Integration tests for binding engine applying transforms to a small scene graph (three.js mock or headless three).
* E2E for UI flows (Cypress), including domain verification flow (mock DNS).
* Load tests: simulate many concurrent public visitors to ensure edge and backend scaling.

**CI/CD**

* Build & upload processed assets as part of pipeline
* Deploy worker images and API services on k8s with helm; use blue/green deploys for new config parsing code.
* Migrate DB with versioned migrations (Flyway, Prisma Migrate).

**Monitoring**

* Sentry for runtime errors.
* Prometheus/Grafana for server metrics (queue length, CPU/GPU utilization).
* Log structured events for analytics (user interactions, conversions, rendering freeze).

---

# 15 — Example: pergola config (concise)

```json
{
  "meta": { "id":"pergola_v1","name":"Pergola", "version":"1.0" },
  "style": { "logo":"https://cdn/.../logo.png", "mode":"stepper" },
  "assets":[{"id":"pergola_glb","url":"https://cdn/.../pergola_v1.glb","namedNodes":{"left_beam":"Beam_left","right_beam":"Beam_right","roof_textile":"Roof_Textile","roof_glass":"Roof_Glass"}}],
  "fields":[
    {"id":"width","type":"number","label":"Width (m)","default":3,"min":1,"max":8,"step":0.1,"price_modifier":{"type":"per_meter","rate_cents":20000}},
    {"id":"roofType","type":"enum","label":"Roof Type","options":["textile","glass"],"default":"textile"},
    {"id":"frameColor","type":"color","label":"Frame color","default":"#4b4b4b"},
    {"id":"showGlassWalls","type":"boolean","label":"Glass walls","default":false}
  ],
  "bindings":[
    {"field_id":"width","actions":[{"type":"setScaleX","target":"Beam_left","value_expr":"fields.width / 3"},{"type":"translateX","target":"Beam_left","value_expr":"(fields.width-3)/2"}]},
    {"field_id":"roofType","when":{"equals":"textile"},"actions":[{"type":"setVisibility","target":["roof_textile"],"value":true},{"type":"setVisibility","target":["roof_glass"],"value":false},{"type":"emit","event":"show_material_field","payload":{"materialField":"textileMaterial"}}]},
    {"field_id":"frameColor","actions":[{"type":"setMaterialColor","target":["Beam_left","Beam_right"],"color_expr":"fields.frameColor"}]}
  ],
  "pricing": {
    "base_price_cents":500000,
    "rules":[
      {"type":"per_meter","field_id":"width","rate_cents":20000},
      {"type":"option_fixed","field_id":"roofType","opt_value":"glass","amount_cents":150000}
    ],
    "currency":"EUR"
  }
}
```

---

# 16 — Example: client-side binding engine (pseudocode TypeScript)

```ts
type Action = { type:string, target?:string[] | string, value?: any, value_expr?: string, ... };

class BindingEngine {
  store: ConfiguratorStore;
  sceneRefs: Map<string, Object3D>;
  evaluator: SafeEvaluator; // JSONLogic or equivalent

  applyFieldChange(fieldId: string, newValue: any) {
    const relevantBindings = config.bindings.filter(b => b.field_id === fieldId);
    for (const b of relevantBindings) {
      if (b.when && !this.evaluator.eval(b.when, { fields: this.store.fields })) continue;
      for (const action of b.actions) {
        this.executeAction(action);
      }
    }
    // request render
    this.requestRender();
  }

  executeAction(action: Action) {
    switch(action.type) {
      case 'setVisibility':
        for (const t of asArray(action.target)) {
          const node = this.sceneRefs.get(t);
          if (node) node.visible = action.value;
        }
        break;
      case 'setMaterialColor':
        const color = action.color_expr ? this.evaluator.evalExpr(action.color_expr, {fields: this.store.fields}) : action.color;
        for (const t of asArray(action.target)) {
          const node = this.sceneRefs.get(t);
          if (node && (node as Mesh).material) {
            const mat = (node as Mesh).material as MeshStandardMaterial;
            mat.color.set(color);
            mat.needsUpdate = true;
          }
        }
        break;
      case 'setScaleX':
        const val = action.value_expr ? this.evaluator.evalExpr(action.value_expr, {fields: this.store.fields}) : action.value;
        for (const t of asArray(action.target)) {
          const node = this.sceneRefs.get(t);
          if (node) node.scale.x = val;
        }
        break;
      // ... other action types
    }
  }
}
```

---

# 17 — Server-side quote verification (pseudocode)

```ts
app.post('/api/quote', async (req,res) => {
  const { orgDomain, configId, fields, customer } = req.body;
  const org = await lookupOrgByDomain(orgDomain); // authoritative mapping from Host to org
  if (!org) return res.status(400);

  const config = await getConfigForOrg(org.id, configId);
  // Validate all fields are allowed & within ranges
  validateFieldsAgainstConfig(config.fields, fields);

  // Compute authoritative price
  const price = computePrice(config, fields, config.pricing);

  // create lead + quote snapshot
  const lead = await createLead(org.id, { customer, config_snapshot: config, fields });
  const quote = await createQuote(org.id, lead.id, { price, breakdown });

  // enqueue thumbnail render job (worker)
  enqueueRenderJob({ asset: config.assets[0], fields, quoteId: quote.id });

  // notify org via webhook/email
  sendNotificationToOrg(org.id, {lead, quote});

  res.json({ quote_id: quote.id, total_cents: price, breakdown });
});
```

---

# 18 — Developer priorities & tradeoffs (how to approach incrementally)

**MVP (fastest path)**

* Use pre-authored GLB assets with named nodes and anchors (no procedural geometry).
* Use client-side binding engine with scale/translate/visibility/material swaps.
* Implement pricing engine server-side with JSONLogic.
* Domain mapping: support subdomains first (orgname.saas.com), then add custom domain with CNAME verification and ACME.

**Next/Scale**

* Add DRACO & KTX2 asset pipeline; LODs & instancing.
* Add worker cluster for image renders & USDZ conversion.
* Add parametric geometry generation + WebWorker/WASM if you need continuous nontrivial geometry.
* Add AR improvements (WebXR, USDZ full support).

---

# 19 — Testing checklist (minimum)

* Unit tests: config validator, expression evaluator, binding engine action handlers.
* Integration: load a sample GLB, apply width change, ensure bounding box and nodes update.
* Security: attempts to reference an asset from another org should be rejected.
* E2E: user flow from creating config → preview → purchase → add DNS record → go live (mock external DNS).
* Performance: measure initial load & interactions on mid-range mobile (target 60fps/30fps for heavy scenes). Use Chrome Lighthouse.

---

# 20 — Observability & analytics

Events to log:

* `config_loaded` (config id, version)
* `asset_loaded` (size, time)
* `user_interaction` (field\_id, old\_value, new\_value)
* `quote_requested` (quote id, total\_cents)
* `domain_verification` steps

These allow you to build conversion funnels (configurator engagement → quote → sale).

---

# 21 — Example checks to perform for uploaded assets (validators)

* Ensure `.glb` contains required `namedNodes` used by config.
* Verify axis and units (meters) — store unit metadata.
* Check polycount — warn if > X polygons.
* Generate preview thumbnail and small glb derivative.

---

# 22 — Closing: key security/business rules to enforce always

* **Server authoritative price**: UI estimate is only an estimate.
* **Domain mapping must be verified** before serving a configurator at custom domain.
* **No arbitrary code** in configs — use a safe evaluator (JSONLogic).
* **Assets must belong to the org** referenced by the config.
* **Immutable snapshots** of config/pricing for every created quote.


