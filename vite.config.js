import { defineConfig } from 'vite';

export default defineConfig({
  base: '/star-wars-duel/',
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true
  }
});