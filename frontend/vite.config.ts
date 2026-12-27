import { fileURLToPath, URL } from 'node:url';

import react from '@vitejs/plugin-react';
import { loadEnv, type Plugin, type ProxyOptions } from 'vite';
import { defineConfig } from 'vitest/config';

import { publicPages } from './vite/publicPages';
import { serviceWorker } from './vite/serviceWorker';

// 127.0.0.1 rather than localhost: Node may resolve localhost to ::1, while
// Docker Compose publishes the API on 127.0.0.1 only.
const DEFAULT_API_PROXY_TARGET = 'http://127.0.0.1:8000';
const DEFAULT_SITE_URL = 'http://localhost:3000';
const ALIAS = { '@': fileURLToPath(new URL('./src', import.meta.url)) };

/**
 * Loads the text font with the page. The browser would otherwise find it only
 * when the first text is shown, and that text would change its width later.
 */
const preloadTextFont: Plugin = {
  name: 'preload-text-font',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(_html, { bundle = {} }) {
      const font = Object.keys(bundle).find((file) => /rubik-latin-wght-normal/.test(file));
      if (!font) throw new Error('The text font is not part of the build.');
      const attrs = { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '' };
      return [{ tag: 'link', attrs: { ...attrs, href: `/${font}` }, injectTo: 'head' }];
    },
  },
};

export default defineConfig(({ mode }) => {
  // These variables have no VITE_ prefix, so they configure the dev server and
  // the build without being exposed to browser code.
  const env = loadEnv(mode, process.cwd(), ['API_PROXY_', 'DEV_SERVER_', 'SITE_URL']);

  // Docker Desktop on Windows and macOS does not forward file-change events
  // from a bind-mounted folder into the container, so the Compose service
  // turns on polling to keep hot reload working.
  const usePolling = env.DEV_SERVER_POLLING === 'true';

  // Proxying /api keeps the API on the page's origin, so the refresh cookie
  // (path /api/v1/auth) and the CSRF cookie behave as in production, where
  // Nginx serves both. The browser's Origin header is forwarded unchanged and
  // must be listed in the backend's CORS_ORIGINS.
  const proxy: Record<string, ProxyOptions> = {
    '/api': { target: env.API_PROXY_TARGET || DEFAULT_API_PROXY_TARGET },
  };

  return {
    plugins: [
      react(),
      preloadTextFont,
      publicPages({ siteUrl: env.SITE_URL || DEFAULT_SITE_URL, alias: ALIAS }),
      serviceWorker(),
    ],
    resolve: { alias: ALIAS },
    server: {
      // The backend's default FRONTEND_URL (used in emailed verification and
      // password-reset links) and CORS_ORIGINS both expect port 3000.
      port: 3000,
      strictPort: true,
      proxy,
      watch: usePolling ? { usePolling: true, interval: 300 } : undefined,
    },
    // Both settings are needed for the scrambles of cubing.js in production.
    // Its worker is one of its own chunks. By default that chunk imports the
    // app's entry for Vite's preload helper, and the helper itself needs a
    // document, so the worker fails with "document is not defined".
    build: {
      modulePreload: {
        // Still preload what index.html needs, but nothing for dynamic
        // imports: preloading is what uses the document.
        resolveDependencies: (_url, deps, { hostType }) => (hostType === 'html' ? deps : []),
      },
      rolldownOptions: {
        output: {
          // Keep the helper out of the entry, so that the worker does not run the app.
          codeSplitting: {
            groups: [{ name: 'preload-helper', test: /vite[\\/]preload-helper/ }],
          },
        },
      },
    },
    preview: {
      port: 3000,
      strictPort: true,
      proxy,
    },
    test: {
      // The browser tests in e2e/ belong to Playwright.
      include: ['src/**/*.test.{ts,tsx}'],
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
    },
  };
});
