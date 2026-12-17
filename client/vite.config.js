import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [
    react(),
    // Makes Drivora installable: writes the app "ID card" (manifest) and a service worker
    VitePWA({
      registerType: 'autoUpdate', // new versions install themselves on the next visit
      // The two app ID cards live in public/: manifest.webmanifest (Drivora) and manifest-admin.webmanifest (Drivora Admin)
      manifest: false,
      workbox: {
        // Never answer /api requests from the cache: shifts and hours must always be fresh
        navigateFallbackDenylist: [/^\/api/, /^\/manual/, /^\/admin-login/],
        // The Help page opens /manual/index.html?role=driver: ignore "role" so the saved copy still matches
        ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^role$/],
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname.startsWith('/api'), handler: 'NetworkOnly' },
        ],
      },
    }),
  ],
  // Two pages: the normal app, and the admin sign-in page with its own Home Screen identity
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        admin: resolve(import.meta.dirname, 'admin-login/index.html'),
      },
    },
  },
  server: {
    port: 5173,
    // The connecting door: /api requests go to the Express server
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
});
