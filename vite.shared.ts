/**
 * Réglages communs aux builds Chrome et Firefox.
 *
 * Pourquoi : le Chrome Web Store a refusé la 1.1.1 (16/12/2026, « Red Titanium », code
 * obscurci). Les relecteurs prennent tout code minifié pour du code caché. Deux sources :
 * - notre propre bundle, minifié par Vite par défaut → `minify: false` ;
 * - `@zip.js/zip.js`, dont l'entrée par défaut embarque un worker minifié et un module
 *   WebAssembly en base64. Vespry ne s'en sert que pour envelopper un zip déjà compressé
 *   dans une entrée AES-256 (`level: 0`, WebCrypto) : ni compression ni worker ne servent.
 *   L'alias pointe vers l'entrée « base » du paquet, en sources lisibles, sans ces blobs.
 *   `encrypt-zip.ts` coupe les workers (`useWebWorkers: false`).
 */
import { fileURLToPath } from 'node:url';
import type { UserConfig } from 'vite';

const zipJsSansBlobs = fileURLToPath(
  new URL('./node_modules/@zip.js/zip.js/lib/zip-core-base.js', import.meta.url),
);

export const lisible = {
  resolve: {
    alias: [{ find: /^@zip\.js\/zip\.js$/, replacement: zipJsSansBlobs }],
  },
} satisfies UserConfig;
