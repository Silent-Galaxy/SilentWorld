import { defineConfig } from 'vite';

export default defineConfig({
  worker: {
    format: 'es'
  },
  optimizeDeps: {
    exclude: ['procedural-animals']
  },
  server: {
    port: 5173,
    open: true
  },
  build: {
    target: 'es2022',
    sourcemap: false
  }
});