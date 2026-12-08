import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The dev server forwards API and catalogue-image requests to the Express server.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
      '/static': 'http://localhost:4000',
    },
  },
});
