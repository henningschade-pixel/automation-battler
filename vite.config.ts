import { defineConfig } from 'vite';
// Kennung dieser Spielversion: im Mehrspieler müssen beide Browser denselben Stand geladen haben
const BUILD = (process.env.GITHUB_SHA || String(Date.now())).slice(0, 12);
export default defineConfig({
  base: './',
  // version.json: die laufende Seite vergleicht damit ihre eigene Kennung und bietet bei Abweichung Neuladen an
  plugins: [{ name: 'version-json', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD }) }); } }],
  define: { __BUILD__: JSON.stringify(BUILD) },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000,
    // weitere Einstiege: das neue Spiel unter /neu/, bis es das alte ersetzt, und sein Map-Designer
    rollupOptions: { input: ['index.html', 'neu/index.html', 'neu/editor.html'] } },
  worker: { format: 'es' },
});
