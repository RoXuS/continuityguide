import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  server: {
    host: '0.0.0.0',
    allowedHosts: ['.tail7daf75.ts.net'],
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
