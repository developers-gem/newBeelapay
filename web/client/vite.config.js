import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/** `vite dev` only: sends every /app/... address to the web app's page, as nginx.conf does on a server. */
const appFallback = {
  name: 'app-fallback',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const path = req.url.split('?')[0];
      if (/^\/admin\/?$/.test(path)) {
        res.writeHead(302, { Location: '/app/admin' });
        res.end();
        return;
      }
      if (/^\/app(\/|$)/.test(path) && !/\.\w+$/.test(path)) req.url = '/app/index.html';
      next();
    });
  },
};

/** In a demo build, src/website gets the JSX runtime that lets the website editor change it (src/demo/editableJsx.jsx). */
const editableWebsite = {
  name: 'editable-website',
  enforce: 'pre',
  resolveId(source, importer) {
    if (!/^react\/jsx-(dev-)?runtime$/.test(source) || !importer?.includes('/src/website/')) return null;
    return this.resolve(fileURLToPath(new URL('src/demo/editableJsx.jsx', import.meta.url)));
  },
};

/**
 * One project, two pages: index.html is the public website (src/website, turned
 * into static HTML by prerender.js) and app/index.html is the web app for
 * customers, shops and staff, which lives under /app.
 */
const packaged = process.env.VITE_PACKAGED === 'true';

export default defineConfig(({ isSsrBuild, mode }) => ({
  // The packaged prototype opens from any folder, without a server's help or a service worker.
  base: packaged ? './' : '/',
  plugins: [
    react(),
    (mode === 'test' || loadEnv(mode, process.cwd()).VITE_DEMO === 'true') && editableWebsite,
    appFallback,
    !isSsrBuild && VitePWA({
      disable: packaged,
      // Only the web app installs and works offline, never the website.
      scope: '/app/',
      // 'prompt' (not 'autoUpdate'): a new service-worker version is
      // downloaded and installed in the background, but never activated
      // silently. App.jsx's <UpdateNotification> (src/components/
      // UpdateNotification.jsx) surfaces the "update available" banner the
      // PWA brief calls for and only applies it when the person clicks
      // "Update" — autoUpdate would swap the app shell under a person's
      // feet mid-session with no notice, which is exactly what this brief
      // item exists to prevent.
      registerType: 'prompt',
      includeAssets: ['favicon-32x32.png', 'favicon-16x16.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'BeelaPay',
        short_name: 'BeelaPay',
        description: 'Multi-currency family finance for South Sudan.',
        theme_color: '#30257F',
        background_color: '#30257F',
        display: 'standalone',
        id: '/app/',
        start_url: '/app/',
        scope: '/app/',
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache ONLY the built app shell (JS/CSS/HTML/icons that `vite
        // build` emits) — never anything from the API. This is the
        // "offline-safe application shell" the PWA brief asks for: the UI
        // chrome can load with no connection, but there is deliberately no
        // runtimeCaching entry below for '/api/**', so every request to
        // the backend always goes straight to the network and is NEVER
        // served from or written to the Cache Storage the service worker
        // controls. That is what the brief's security constraint requires
        // ("Never cache sensitive financial data, authentication tokens or
        // KYC documents in an insecure offline cache") — there is simply
        // no cache for any of that data to land in, by construction, not
        // by a runtime check that could be bypassed or misconfigured.
        navigateFallback: '/app/index.html',
        globIgnores: ['index.html', '**/website-*', 'app-preview/**', '**/*.webp'],
        runtimeCaching: [],
      },
      devOptions: { enabled: false },
    }),
  ],
  build: isSsrBuild ? {} : { rollupOptions: { input: { website: 'index.html', app: 'app/index.html' } } },
  // The API answers at the same address as the pages, here and on a server.
  server: { port: 5173, proxy: { '/api': 'http://localhost:4000' } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
  },
}));
