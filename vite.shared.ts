/**
 * Réglages communs aux builds Chrome et Firefox.
 *
 * Pourquoi : le Chrome Web Store a refusé la 1.1.1 (16/12/2026, « Red Titanium », code
 * obscurci). Les relecteurs prennent tout code minifié pour du code caché. Trois sources :
 * - notre propre bundle, minifié par Vite par défaut → `minify: false` ;
 * - `@zip.js/zip.js`, dont l'entrée par défaut embarque un worker minifié et un module
 *   WebAssembly en base64. Vespry ne s'en sert que pour envelopper un zip déjà compressé
 *   dans une entrée AES-256 (`level: 0`, WebCrypto) : ni compression ni worker ne servent.
 *   L'alias pointe vers l'entrée « base » du paquet, en sources lisibles, sans ces blobs.
 *   `encrypt-zip.ts` coupe les workers (`useWebWorkers: false`) ;
 * - `@transcend-io/conflux`, compilé avec `@babel/runtime-corejs3` : il tire tout core-js
 *   (polyfills pour IE, `IE_PROTO`, iframes `javascript:`). Même non minifié, ce code a fait
 *   refuser la 1.2.1 (18/12/2026, même motif, extrait cité dans `offscreen-*.js`). Un
 *   navigateur MV3 a tout en natif : `sansCoreJs` remplace chaque import core-js par la
 *   fonction native, et les helpers de classe par ceux de `@babel/runtime` (sans core-js).
 */
import { fileURLToPath } from 'node:url';
import type { Plugin, UserConfig } from 'vite';

const zipJsSansBlobs = fileURLToPath(
  new URL('./node_modules/@zip.js/zip.js/lib/zip-core-base.js', import.meta.url),
);

/**
 * Équivalent natif de chaque module `@babel/runtime-corejs3/core-js/*` importé par conflux.
 * Les « instance » de Babel renvoient la MÉTHODE (appelée ensuite par `.call(objet, …)`).
 * Un import absent de cette table fait ÉCHOUER le build : jamais de core-js en silence.
 */
const NATIFS: Record<string, string> = {
  'date/now': 'Date.now',
  'global-this': 'globalThis',
  'instance/ends-with': '(it) => it.endsWith',
  'instance/for-each': '(it) => it.forEach',
  'instance/slice': '(it) => it.slice',
  'instance/trim': '(it) => it.trim',
  'object/create': 'Object.create',
  'object/keys': 'Object.keys',
  'reflect/construct': 'Reflect.construct',
};

const PREFIXE_NATIF = '\0corejs-natif:';

function sansCoreJs(): Plugin {
  return {
    name: 'vespry-sans-core-js',
    enforce: 'pre',
    resolveId(source) {
      const coreJs = /^@babel\/runtime-corejs3\/core-js(?:-stable)?\/(.+?)(?:\.js)?$/.exec(source);
      if (coreJs) {
        const nom = coreJs[1] ?? '';
        if (!(nom in NATIFS)) {
          throw new Error(`core-js « ${nom} » sans équivalent natif : l'ajouter à NATIFS (vite.shared.ts)`);
        }
        return PREFIXE_NATIF + nom;
      }
      const helper = /^@babel\/runtime-corejs3\/helpers\/(?:esm\/)?(.+?)(?:\.js)?$/.exec(source);
      if (helper) {
        // `@babel/runtime` n'exporte pas `helpers/esm/*` : sa carte `exports` sert l'ESM
        // sous `helpers/<nom>` (condition `import`).
        return this.resolve(`@babel/runtime/helpers/${helper[1]}`);
      }
      return null;
    },
    load(id) {
      if (!id.startsWith(PREFIXE_NATIF)) return null;
      const nom = id.slice(PREFIXE_NATIF.length);
      return `export default ${NATIFS[nom]};\n`;
    },
  };
}

export const lisible = {
  plugins: [sansCoreJs()],
  resolve: {
    alias: [{ find: /^@zip\.js\/zip\.js$/, replacement: zipJsSansBlobs }],
  },
} satisfies UserConfig;
