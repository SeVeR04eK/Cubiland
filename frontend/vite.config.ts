import { fileURLToPath, URL } from 'node:url';

import react from '@vitejs/plugin-react';
import { loadEnv, type ProxyOptions } from 'vite';
import { defineConfig } from 'vitest/config';

// 127.0.0.1 rather than localhost: Node may resolve localhost to ::1, while
// Docker Compose publishes the API on 127.0.0.1 only.
const DEFAULT_API_PROXY_TARGET = 'http://127.0.0.1:8000';

export default defineConfig(({ mode }) => {
  // API_PROXY_TARGET has no VITE_ prefix, so it configures the dev server
  // without being exposed to browser code.
  const env = loadEnv(mode, process.cwd(), 'API_PROXY_');

  // Proxying /api keeps the API on the page's origin, so the refresh cookie
  // (path /api/v1/auth) and the CSRF cookie behave as in production, where
  // Nginx serves both. The browser's Origin header is forwarded unchanged and
  // must be listed in the backend's CORS_ORIGINS.
  const proxy: Record<string, ProxyOptions> = {
    '/api': { target: env.API_PROXY_TARGET || DEFAULT_API_PROXY_TARGET },
  };

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      // The backend's default FRONTEND_URL (used in emailed verification and
      // password-reset links) and CORS_ORIGINS both expect port 3000.
      port: 3000,
      strictPort: true,
      proxy,
    },
    preview: {
      port: 3000,
      strictPort: true,
      proxy,
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
    },
  };
});
