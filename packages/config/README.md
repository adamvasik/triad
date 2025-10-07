# @triad/config

This package provides the canonical schema and runtime engine for 3D product configurations. It is the foundation for the universal 3D configurator, responsible for validating configuration files and executing their binding logic in a deterministic way.

## Core Features

-   **Schema Validation**: Uses Zod to ensure that configuration files adhere to the canonical schema.
-   **Expression Evaluator**: A simple, powerful mini-evaluator (similar to JSONLogic) for conditional bindings.
-   **Binding Engine**: A runtime that takes a valid configuration and applies `setVisibility` and `setColor` actions to a 3D scene.

---

## Installation

This is a private package within the monorepo. Ensure dependencies are installed from the root directory:

```bash
pnpm install
```

---

## Usage

### 1. Loading and Validating a Config

You can load a JSON configuration and validate it against the `ConfigSchema`.

```typescript
import { ConfigSchema, Config } from './schema';
import * as myConfigJson from './path/to/your/config.json';

// Validate the raw JSON
const validationResult = ConfigSchema.safeParse(myConfigJson);

if (!validationResult.success) {
  console.error('Invalid configuration:', validationResult.error.errors);
  throw new Error('Configuration validation failed.');
}

// Use the validated and typed config object
const config: Config = validationResult.data;

console.log(`Successfully validated config: ${config.meta.name}`);
```

### 2. Executing Bindings with the Engine

The `BindingEngine` connects a configuration to a 3D scene (via a `SceneAdapter`). It processes field updates and executes the defined bindings.

```typescript
import { BindingEngine, MockScene } from './engine';
import { Config } from './types';

// Assume 'config' is a validated Config object
const config: Config = { /* ... your config object ... */ };

// Use the MockScene for testing, or implement a SceneAdapter for your 3D library
const scene = new MockScene(['body', 'spoiler']);

// Create the engine
const engine = new BindingEngine(config, scene);

// Update a field value, which triggers the relevant bindings
engine.updateField('color', '#ff0000');

// The scene's state is now updated
console.log(scene.nodes['body'].color); // -> '#ff0000'

engine.updateField('showSpoiler', true);
console.log(scene.nodes['spoiler'].visible); // -> true
```

---

## Example Config Snippet

Here is a minimal example of a configuration for a car, demonstrating fields and bindings.

```json
{
  "meta": {
    "id": "car_v1",
    "name": "Car Config"
  },
  "assets": [],
  "fields": [
    {
      "id": "color",
      "type": "color",
      "label": "Color",
      "default": "#fff"
    }
  ],
  "bindings": [
    {
      "fieldId": "color",
      "actions": [
        {
          "type": "setColor",
          "target": ["body"],
          "color": { "var": "fields.color" }
        }
      ]
    }
  ]
}
```

---

## Running Tests

The package includes a full suite of unit and integration tests. To run them, use the `test` script from within the package directory or filter from the root.

```bash
# From the root of the monorepo
pnpm --filter @triad/config test
```