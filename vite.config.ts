import { defineConfig } from 'vite';
// Kennung dieser Spielversion: im Mehrspieler müssen beide Browser denselben Stand geladen haben
const BUILD = (process.env.GITHUB_SHA || String(Date.now())).slice(0, 12);
export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(BUILD) },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
  worker: { format: 'es' },
});
