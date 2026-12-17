import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    // Makes Drivora installable: writes the app "ID card" (manifest) and a service worker
    VitePWA({
      registerType: 'autoUpdate', // new versions install themselves on the next visit
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon-64.png'],
      manifest: {
        name: 'Drivora',
        short_name: 'Drivora',
        description: 'Shifts, hours and availability for transport contractors and drivers',
        id: '/',
        start_url: '/',
        scope: '/',
        display: 'standalone',      // opens full screen, without the browser address bar
        orientation: 'portrait',
        background_color: '#0F2A44',
        theme_color: '#0F2A44',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Never answer /api requests from the cache: shifts and hours must always be fresh
        navigateFallbackDenylist: [/^\/api/, /^\/manual/],
        // The Help page opens /manual/index.html?role=driver: ignore "role" so the saved copy still matches
        ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^role$/],
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname.startsWith('/api'), handler: 'NetworkOnly' },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    // The connecting door: /api requests go to the Express server
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
});
