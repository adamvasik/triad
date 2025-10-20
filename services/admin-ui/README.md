# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is currently not compatible with SWC. See [this issue](https://github.com/vitejs/vite-plugin-react/issues/428) for tracking the progress.

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

## Authentication

This application uses a token-based authentication system with an in-memory access token and an `httpOnly` refresh token cookie.

### Flow

1.  **Sign-in/Sign-up**: The user provides credentials, and the application sends them to the API.
2.  **Token Issuance**: The API returns an access token and sets a secure, `httpOnly` refresh token cookie.
3.  **In-Memory Storage**: The access token is stored in memory in the `apiClient`. It is never stored in `localStorage` or `sessionStorage`.
4.  **Authenticated Requests**: The `apiClient` automatically injects the access token into the `Authorization` header for all outgoing requests.
5.  **Token Refresh**: If a request returns a 401 Unauthorized error, the `apiClient` automatically attempts to refresh the access token by sending the refresh token cookie to a dedicated endpoint.
6.  **Single-Flight Refresh**: If multiple requests fail simultaneously, only one refresh request is sent. All other failed requests are queued and retried after a new access token is obtained.
7.  **Session Restoration**: On application load, the application attempts to restore the session by calling the refresh endpoint.
8.  **Sign-out**: When the user signs out, the in-memory access token is cleared. The server is responsible for invalidating the refresh token.

### Local Testing

To test the authentication flow locally, you will need to have the corresponding backend service and the PostgreSQL database running.

1.  **Start the database:**
    ```bash
    docker compose -f ../../infra/docker-compose.yml up -d postgres
    ```

2.  **Start the backend API:**
    ```bash
    cd ../api
    npm run start:dev
    ```

3.  **Start the admin UI:**
    ```bash
    npm run dev
    ```