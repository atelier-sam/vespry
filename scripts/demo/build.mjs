#!/usr/bin/env node
/** Régénère site/public/demo/{en,fr} avec le moteur. Usage : node scripts/demo/build.mjs */
import { execFileSync } from 'node:child_process';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
await build({
  root, configFile: false, logLevel: 'warn',
  ssr: { noExternal: true },
  build: { ssr: join(here, 'generate.ts'), outDir: join(here, 'dist'), target: 'node22', emptyOutDir: true },
});
for (const lang of ['en', 'fr']) {
  // Fuseau fixe : les heures affichées ne dépendent pas de la machine.
  execFileSync(process.execPath, [join(here, 'dist', 'generate.js'), lang, root], { stdio: 'inherit', env: { ...process.env, TZ: 'Europe/Paris' } });
}
