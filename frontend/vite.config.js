import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development, forward /api to the local backend (same path Nginx uses in production).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://127.0.0.1:3000' },
  },
});
