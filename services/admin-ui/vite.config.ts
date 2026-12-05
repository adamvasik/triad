import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react()],
    define: {
      'globalThis.__TRIAD_PREVIEW_ORIGIN__': JSON.stringify(env.VITE_PREVIEW_ORIGIN || ''),
      'globalThis.__TRIAD_LICENSING_EMAIL__': JSON.stringify(env.VITE_LICENSING_EMAIL || ''),
    },
    resolve: {
      alias: {
        '@triad/config': path.resolve(__dirname, '../../packages/config/src'),
        '@triad/editor-mvp': path.resolve(__dirname, '../../packages/editor-mvp/src/lib.ts'),
      },
      dedupe: ['react', 'react-dom', 'three', '@react-three/fiber', '@react-three/drei'],
    },
    server: {
      port: 3000,
      proxy: {
        '/api': {
          target: 'http://localhost:4000',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api/, '/v1'),
        },
      },
    },
  };
});
