/// <reference types="vitest/config" />
import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';
import { crx } from '@crxjs/vite-plugin';
import manifest from './src/manifest.firefox';
import { lisible } from './vite.shared';

/**
 * Build d'extension MV3 — port Firefox.
 *
 * Identique au `vite.config.ts` Chrome, à trois différences près :
 *
 * 1. `manifest` pointe sur `src/manifest.firefox.ts` (event page +
 *    `browser_specific_settings.gecko`, pas d'`offscreen`).
 * 2. `outDir` = `dist-firefox/` pour ne pas piétiner le build Chrome (`dist/`).
 *    Permet d'avoir les deux builds côte à côte (utile pour le dev et la CI).
 * 3. Pas d'entrée `offscreen.html` — le moteur d'export vit dans l'event page
 *    background (`src/firefox/background.ts`), pas dans un document offscreen.
 *
 * Le reste (Preact, target ES2022, @crxjs) est partagé pour que les deux
 * builds produisent un comportement identique côté UI / content scripts.
 */
export default defineConfig({
  ...lisible,
  define: { __VESPRY_TEST_PACER__: 'false' },
  plugins: [
    ...lisible.plugins,
    preact(),
    crx({
      manifest,
      browser: 'firefox',
      // Le chargeur de CRXJS importe `./discord-bridge….js` ; dans le monde MAIN, Firefox résout ce
      // chemin sous discord.com et le bridge ne se charge jamais (1.2.3 et avant : « session non détectée »).
      // Un script autonome n'importe rien. Preuve : scripts/e2e-firefox.
      contentScripts: { standaloneFiles: ['src/content/discord-bridge.ts'] },
    }),
  ],
  build: {
    target: 'es2022',
    // Jamais minifié, comme le build Chrome (refus « code obscurci » du Chrome Web Store, 16/12/2026).
    minify: false,
    outDir: 'dist-firefox',
    emptyOutDir: true,
  },
});
