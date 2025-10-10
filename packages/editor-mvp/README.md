# Editor MVP

This package contains the Editor MVP for the Universal 3D Configurator Platform. It's a standalone React application that allows for the creation, editing, and live preview of 3D product configurators.

This editor is built on top of the Stage 1 `@triad/config` package, which provides the configuration schema, validation, and the core `BindingEngine` for runtime evaluation.

## Key Features

- **Field Editor**: Create and edit fields of different types (Color, Boolean, Enum).
- **Binding Editor**: Create and edit bindings that link fields to actions in the 3D scene (e.g., `setColor`, `setVisibility`).
- **Live 3D Preview**: See your changes reflected in a live `react-three-fiber` preview panel in real-time.
- **Import/Export**: Save your configurations as JSON files and load them back into the editor.
- **Schema Validation**: All imported configurations are validated against the official `ConfigSchema` to ensure correctness.

## How It Works

The editor is composed of three main parts:

1.  **Sidebar**: Lists all the fields and bindings in the current configuration. You can add new items or select existing ones to edit. It also contains the import/export controls.
2.  **Property Panel**: This area dynamically changes based on your selection.
    - **Live Controls**: A set of UI controls that let you change the live values of the fields to test the configurator.
    - **Editor**: When you select a field or binding from the sidebar, this panel shows a form to edit its properties (e.g., a field's default value or a binding's target node).
3.  **Preview Panel**: A 3D scene that renders a mock model. It runs the `BindingEngine` from Stage 1 and applies updates in real-time as you interact with the Live Controls.

## Getting Started

### Prerequisites

- [pnpm](https://pnpm.io/)
- Node.js

### Installation

1.  Navigate to the root of the monorepo.
2.  Install all dependencies:
    ```bash
    pnpm install
    ```
3.  Build the required workspace dependencies. The editor depends on `@triad/config`.
    ```bash
    pnpm --filter @triad/config build
    ```

### Running the Editor

To start the editor in development mode, run the following command from the monorepo root:

```bash
pnpm --filter @triad/editor-mvp dev
```

This will start a Vite development server, and you can access the editor at the URL provided (usually `http://localhost:5173`).

## Usage

1.  **Add a Field**: Click the "Add Field" button in the sidebar. A new field will appear in the list.
2.  **Edit a Field**: Click on a field in the sidebar. The Property Panel will show a form where you can edit its label, default value, and other properties.
3.  **Add a Binding**: Click the "Add Binding" button. A new binding will be created, by default targeting the first field in your list.
4.  **Edit a Binding**: Click on a binding in the sidebar. The Property Panel will show a form where you can configure which field triggers it and what actions it performs (e.g., `setColor` on the `body` mesh).
5.  **Test the Preview**: Use the "Live Controls" at the top of the middle panel to change field values. For example, use the color picker for a color field. The 3D preview on the right should update instantly.
6.  **Save Your Work**: Click "Export JSON" to save your configuration to a file.
7.  **Load a Configuration**: Click "Import JSON" to load a previously saved configuration file.

## Testing

The editor includes a suite of unit and integration tests to ensure its components and hooks are working correctly.

To run the tests, execute the following command from the monorepo root:

```bash
pnpm --filter @triad/editor-mvp test
```