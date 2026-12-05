import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [react()],
    define: {
      'globalThis.__TRIAD_TURNSTILE_SITE_KEY__': JSON.stringify(
        env.VITE_TURNSTILE_SITE_KEY || '',
      ),
    },
    resolve: {
      alias: {
        '@triad/config': path.resolve(__dirname, '../../packages/config/src'),
      },
      dedupe: ['react', 'react-dom', 'three', '@react-three/fiber', '@react-three/drei'],
    },
    server: {
      port: 3001,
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
