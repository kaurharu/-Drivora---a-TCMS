import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // The connecting door: /api requests go to the Express server
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
});