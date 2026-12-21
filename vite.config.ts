/// <reference types="vitest/config" />
import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { crx } from '@crxjs/vite-plugin';
import manifest from './src/manifest';
import { lisible } from './vite.shared';

// Build d'extension MV3. @crxjs gère les content scripts, le service worker,
// le HMR et l'émission du manifeste. La config Vitest est colocalisée.
export default defineConfig(({ mode }) => ({
  define: { __VESPRY_TEST_PACER__: JSON.stringify(mode === 'vespry-e2e') },
  ...lisible,
  plugins: [...lisible.plugins, preact(), crx({ manifest })],
  build: {
    target: 'es2022',
    outDir: mode === 'vespry-e2e' ? 'dist-e2e' : 'dist',
    // Jamais minifié : le Chrome Web Store a refusé la 1.1.1 (16/12/2026, « Red Titanium »,
    // code obscurci) sur le polyfill core-js minifié qu'apporte conflux. Un code lisible
    // est aussi ce qu'un utilisateur prudent veut pouvoir relire dans le paquet.
    minify: false,
    rollupOptions: {
      // Page d'extension chargée à l'exécution par chrome.offscreen — pas
      // déclarée dans le manifeste, donc explicitée en point d'entrée.
      input: { offscreen: 'src/offscreen/offscreen.html' },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    setupFiles: ['./src/test-setup.ts'],
  },
}));
