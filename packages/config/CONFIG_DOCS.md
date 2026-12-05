# @triad/config Documentation

## Overview
`@triad/config` provides a schema‑driven configuration system for defining 3‑D scenes, assets, fields, and bindings. It uses **Zod** for runtime validation and exports matching TypeScript types. The configuration is consumed by the **BindingEngine** and **R3fSceneAdapter** to drive a Three.js scene.

---
## Schema Reference

### ConfigMetaSchema / `ConfigMeta`
```ts
export const ConfigMetaSchema = z.object({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  themes: z.record(z.enum(['futuristic','professional','sleek','modern']), ThemeSchema).optional(),
});
```
* `id`, `name`, `version` – basic package metadata.
* `themes` – optional map of theme identifiers to a `ThemeSchema` (see below).

### ThemeSchema
```ts
export const ThemeSchema = z.object({
  id: z.string(),
  name: z.string(),
  colors: z.record(z.string()), // e.g. { primary: '#ff0000', cta: '#00ff00' }
});
```
Defines a colour palette that can be referenced by UI components.

---
### AssetRefSchema / `AssetRef`
```ts
export const AssetRefSchema = z.object({
  id: z.string(),
  type: z.string(),
  url: z.string(),
  unit: z.string().optional(),
  scaleReference: z.object({
    width: z.number().optional(),
    height: z.number().optional(),
    depth: z.number().optional(),
  }).optional(),
  namedNodes: z.record(z.string()).optional(),
  anchors: z.record(z.object({
    node: z.string(),
    pivot: z.tuple([z.number(),z.number(),z.number()]),
  })).optional(),
  moduleMetadata: z.array(z.object({
    id: z.string(),
    length: z.number(),
    authorPivot: z.tuple([z.number(),z.number(),z.number()]),
  })).optional(),
  actions: z.array(z.lazy(() => BindingActionSchema)).optional(),
});
```
Describes a 3‑D asset (GLTF, OBJ, etc.) and optional metadata used by the engine.

---
### Field Schemas (`FieldSchema` discriminated union)
All field schemas share `id`, `type`, and `label`.

#### ScalarFieldSchema
```ts
export const ScalarFieldSchema = z.object({
  id: z.string(),
  type: z.literal('scalar'),
  label: z.string(),
  default: z.number(),
  min: z.number().optional(),
  max: z.number().optional(),
  unit: z.string().optional(),
  control: z.enum(['slider','input','input-slider']).optional(),
});
```
*Typical use*: a numeric slider that maps to a `TransformAction.translate` or `scale` component.

#### DimensionFieldSchema
```ts
export const DimensionFieldSchema = z.object({
  id: z.string(),
  type: z.literal('dimension'),
  label: z.string(),
  default: z.number(),
  min: z.number().optional(),
  max: z.number().optional(),
  unit: z.string().optional(),
  axes: z.array(z.enum(['x','y','z'])),
});
```
Used for per‑axis dimensions (e.g., width, height) and feeds into `ScaleByDimensionAction`.

#### EnumFieldSchema
```ts
export const EnumFieldSchema = z.object({
  id: z.string(),
  type: z.literal('enum'),
  label: z.string(),
  options: z.array(z.string()),
  default: z.string(),
});
```
Maps to a dropdown UI; the selected value can be used in any `Expression`.

#### BooleanFieldSchema
```ts
export const BooleanFieldSchema = z.object({
  id: z.string(),
  type: z.literal('boolean'),
  label: z.string(),
  default: z.boolean(),
});
```
Typically drives a `SetVisibilityAction`.

#### ColorFieldSchema
```ts
export const ColorFieldSchema = z.object({
  id: z.string(),
  type: z.literal('color'),
  label: z.string(),
  default: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  control: z.enum(['picker','texture']).optional(),
  textureSettings: TextureSettingsSchema.optional(),
});
```
*Picker* → `SetColorAction`; *Texture* → texture upload used by the engine.

---
### BindingSchema / `Binding`
```ts
export const BindingSchema = z.object({
  fieldId: z.string(),
  when: ExpressionSchema.optional(),
  stages: z.array(z.object({
    name: z.enum(['pre','scale','layout','finalize']),
    actions: z.array(BindingActionSchema),
  })).optional(),
});
```
Associates a field with one or more action stages. The optional `when` expression allows conditional execution.

---
### Action Schemas (`BindingActionSchema` discriminated union)
| Action Type | Schema | Engine Effect |
|------------|--------|---------------|
| `setVisibility` | `SetVisibilityActionSchema` | Calls `sceneAdapter.setVisibility(targetIds, value)` |
| `setColor` | `SetColorActionSchema` | Calls `sceneAdapter.setColor(targetIds, colour)` |
| `scaleByDimension` | `ScaleByDimensionActionSchema` | Uses asset dimensions to compute scale factors for `target` meshes |
| `transform` | `TransformActionSchema` | Applies translation/rotation/scale via Three.js `Object3D` methods |
| `moveWithAnchor` | `MoveWithAnchorActionSchema` | Moves meshes between named anchors |
| `repeatModule` | `RepeatModuleActionSchema` | Instantiates repeated modules along an axis |
| `reflowLayout` | `ReflowLayoutActionSchema` | Arranges a set of meshes in a grid/linear layout |
| `stretchGeometry` | `StretchGeometryActionSchema` | Scales geometry along a single axis |

---
## Engine Mapping
The **BindingEngine** (see `src/engine.ts`) reads a `Config` object and creates a runtime representation. For each **field**:
1. A UI control is generated based on the field's `control` (slider, picker, etc.).
2. When the UI value changes, the engine evaluates any `Expression` linked to the field and triggers the associated **binding**.
3. The binding's **actions** are dispatched to the **R3fSceneAdapter** (`src/R3fSceneAdapter.ts`).
   - `TransformAction` → `adapter.applyTransform(target, { translate, rotate, scale })`
   - `SetColorAction` → `adapter.setMaterialColor(target, colour)`
   - `ScaleByDimensionAction` → `adapter.scaleByAssetDimensions(target, assetId, axes, anchor)`
   - etc.

A helpful table summarising the mapping:

| Field Type | UI Control | Primary Engine Method |
|------------|------------|-----------------------|
| `scalar` (slider/input) | Slider / Number Input | `applyTransform` (scale or translate) |
| `dimension` | Multi‑axis Slider | `scaleByAssetDimensions` |
| `enum` | Dropdown | Used in `Expression` evaluation |
| `boolean` | Toggle Switch | `setVisibility` |
| `color` (picker) | Color Picker | `setMaterialColor` |
| `color` (texture) | File Upload | `applyTexture` (via `textureSettings`) |

---
## Usage Examples
### Minimal Config
```json
{
  "meta": { "id": "demo", "name": "Demo Config", "version": "1.0.0" },
  "fields": [
    { "id": "color1", "type": "color", "label": "Main Color", "default": "#ff0000", "control": "picker" },
    { "id": "scaleX", "type": "scalar", "label": "Scale X", "default": 1, "min": 0.1, "max": 5, "control": "slider" }
  ],
  "bindings": [
    {
      "fieldId": "color1",
      "stages": [{ "name": "pre", "actions": [{ "type": "setColor", "target": ["mesh1"], "color": { "var": "fields.color1" } }] }
    },
    {
      "fieldId": "scaleX",
      "stages": [{ "name": "pre", "actions": [{ "type": "transform", "target": ["mesh1"], "scale": [{ "var": "fields.scaleX" }, 1, 1] }] }
    }
  ]
}
```
### Scaling by Asset Dimensions
```json
{
  "fields": [{ "id": "size", "type": "dimension", "label": "Size", "default": 1, "axes": ["x","y","z"] }],
  "bindings": [{
    "fieldId": "size",
    "stages": [{
      "name": "scale",
      "actions": [{
        "type": "scaleByDimension",
        "target": ["meshBox"],
        "baseAssetId": "boxAsset",
        "axes": ["x","y","z"]
      }]
    }]
  }]
}
```
---
## Testing Guidance
The package already contains a test suite under `src/tests`. To run:
```bash
pnpm install   # from repository root if dependencies are missing
pnpm --filter @triad/config test
```
Key tests to look at:
* `src/tests/schema.test.ts` – validates each Zod schema.
* `src/tests/engine.test.ts` – checks that a sample config correctly produces engine actions.
* `src/tests/R3fSceneAdapter.test.ts` – ensures the adapter methods update a mock Three.js scene.
When adding documentation, consider adding a **snapshot test** that renders the generated markdown (using `jest-snapshot`) to guarantee it stays in sync with the code.

---
## FAQ / Gotchas
* **Field IDs must be unique** – duplicate IDs will cause the engine to overwrite values.
* **Expression syntax** – use the `ExpressionSchema` forms (`{ var: 'fields.myField' }`, `{ '+': [..] }`). The older `op`/`path` style is deprecated.
* **Theme usage** – UI components read `config.meta.themes` via the `useTheme` hook; missing themes fall back to defaults.
* **Asset actions** – only assets that expose `namedNodes` can be targeted by actions like `setVisibility`.

---
*Documentation generated on 2025‑11‑28.*
