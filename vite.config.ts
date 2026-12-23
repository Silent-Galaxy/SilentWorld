import { fileURLToPath } from 'node:url';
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
    ,
    rolldownOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        studio: fileURLToPath(new URL('./studio.html', import.meta.url))
      }
    }
  }
});