#!/usr/bin/env node
/**
 * Produit les dix images des fiches de boutique (1280 × 800) : docs/publishing/images/<en|fr>-<1..5>.png.
 *
 * Elles sont composées par docs/publishing/images/index.html à partir des captures réelles de images/src/.
 * Avant ce script, l'étape était manuelle (CHECKLIST.md) et les images restaient en retard sur l'interface.
 * À lancer sur l'Unraid (image playwright), jamais sur le Mac.
 *
 * Usage : node scripts/publishing-images.mjs
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };

// Le gabarit charge ses polices et captures par des chemins absolus depuis la racine du dépôt.
const serveur = createServer(async (req, res) => {
  const chemin = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (chemin.includes('..')) return res.writeHead(400).end();
  try {
    const octets = await readFile(join(RACINE, chemin));
    res.writeHead(200, { 'Content-Type': TYPES[extname(chemin)] ?? 'application/octet-stream' }).end(octets);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
const port = serveur.address().port;

const navigateur = await chromium.launch();
try {
  const page = await navigateur.newPage({ viewport: { width: 1280, height: 800 } });
  for (const langue of ['en', 'fr']) {
    for (let n = 1; n <= 5; n++) {
      await page.goto(`http://127.0.0.1:${port}/docs/publishing/images/index.html?n=${n}&l=${langue}`);
      await page.evaluate(() => document.fonts.ready);
      // Une capture manquante rendrait un cadre vide sur la fiche : on refuse plutôt que de publier ça.
      const vides = await page.evaluate(async () => {
        const urls = [...document.querySelectorAll('*')]
          .map((e) => getComputedStyle(e).backgroundImage)
          .flatMap((b) => [...b.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]));
        const statuts = await Promise.all(urls.map((u) => fetch(u).then((r) => r.ok, () => false)));
        return urls.filter((_, i) => !statuts[i]);
      });
      if (vides.length) throw new Error(`${langue}-${n} : images introuvables ${vides.join(', ')}`);
      await page.screenshot({ path: join(RACINE, `docs/publishing/images/${langue}-${n}.png`) });
      console.log(`✓ ${langue}-${n}.png`);
    }
  }
} finally {
  await navigateur.close();
  serveur.close();
}
