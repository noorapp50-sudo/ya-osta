import { defineConfig } from 'vite';

// The built site is committed to docs/ so GitHub Pages can serve it straight
// from the main branch: no CI minutes, no deploy step to break.
export default defineConfig({
  base: '/ya-osta/',
  build: {
    target: 'es2020',
    outDir: 'docs',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
    sourcemap: false,
  },
});
