import { defineConfig } from 'vite';
// Relative base so the build runs from any GitHub Pages sub-path.
export default defineConfig({ base: './', server: { port: 5199, strictPort: true, hmr: false }, build: { target: 'esnext', chunkSizeWarningLimit: 3000 } });
