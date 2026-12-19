import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const shim = (f: string) => fileURLToPath(new URL(`./lab/shims/${f}`, import.meta.url));

/**
 * Mana lab: interactive design page built from the real engine and card components.
 * React comes from a CDN in the published page (see lab/index.html), so the bundle
 * holds only project code.
 */
export default defineConfig(({ command }) => ({
  root: 'lab',
  plugins: [react()],
  base: './',
  resolve:
    command === 'build'
      ? {
          alias: [
            { find: /^react\/jsx-runtime$/, replacement: shim('jsx-runtime.ts') },
            { find: /^react\/jsx-dev-runtime$/, replacement: shim('jsx-runtime.ts') },
            { find: /^react-dom\/client$/, replacement: shim('react-dom-client.ts') },
            { find: /^react$/, replacement: shim('react.ts') },
          ],
        }
      : undefined,
  build: {
    outDir: '../dist-lab',
    emptyOutDir: true,
    target: 'es2022',
    minify: false,
    rollupOptions: { input: { index: fileURLToPath(new URL('./lab/index.html', import.meta.url)), tour: fileURLToPath(new URL('./lab/tour.html', import.meta.url)), colored: fileURLToPath(new URL('./lab/colored.html', import.meta.url)), progression: fileURLToPath(new URL('./lab/progression.html', import.meta.url)) } },
  },
}));
