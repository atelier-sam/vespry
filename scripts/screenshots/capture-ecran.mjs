#!/usr/bin/env node
/**
 * Captures de relecture de l'interface (pas celles des boutiques) : chaque état, aux tailles réelles.
 *   node scripts/demo/build.mjs && node scripts/screenshots/capture-ecran.mjs [fr-FR] [dossier]
 * Le harnais (`dist/`) doit être construit : `npx vite build --config scripts/screenshots/vite.config.ts`.
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const locale = process.argv[2] ?? 'fr-FR';
const out = resolve(process.argv[3] ?? join(root, 'shots'));
await mkdir(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (q, r) => {
  try {
    const f = q.url.split('?')[0];
    r.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' });
    r.end(await readFile(join(here, 'dist', f)));
  } catch { r.writeHead(404); r.end(); }
});
await new Promise((ok) => server.listen(0, ok));
const url = `http://localhost:${server.address().port}/harness.html?v=1.3.0`;
const media = JSON.parse(await readFile(join(root, 'scripts/demo/dist', `media-${locale.slice(0, 2)}.json`), 'utf8'));
const browser = await chromium.launch({ args: [`--lang=${locale}`] });

async function state(name, [width, height], act, scene = '') {
  const ctx = await browser.newContext({ viewport: { width, height }, locale, reducedMotion: 'reduce', colorScheme: 'dark' });
  await ctx.route(/^https:\/\//, (route) => {
    const file = media[route.request().url().split('?')[0]];
    return file ? route.fulfill({ path: join(root, 'scripts/demo/media', file) }) : route.abort();
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url + scene);
  await page.waitForSelector('.v-crow', { timeout: 10_000 });
  await act?.(page);
  await page.waitForTimeout(400);
  // Débordements horizontaux : le défaut qui suit toujours un texte agrandi.
  const wide = await page.evaluate(() => [...document.getElementById('vespry-overlay-host').shadowRoot.querySelectorAll('.v-win *')]
    .filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).overflowX === 'visible' && getComputedStyle(e).display !== 'inline')
    .map((e) => `${e.className}:${e.scrollWidth - e.clientWidth}`).slice(0, 8));
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log(name, wide.join(' ') || 'ok', errors.join(' | '));
  await ctx.close();
}
const open = async (p) => { await p.locator('.v-crow').nth(1).click(); await p.waitForSelector('.v-msg'); await p.locator('.v-crow .v-cbx').nth(1).click(); };
await Promise.all([
  state('salon-1440', [1440, 900], open),
  state('salon-1280', [1280, 720], open),
  state('groupes-1440', [1440, 1000], async (p) => { await open(p); for (const g of ['filters', 'file']) await p.locator(`.v-group[data-group=${g}] > summary`).click(); }),
  state('aide-clair-1440', [1440, 900], async (p) => { await open(p); for (let i = 0; i < 1; i += 1) await p.locator('.v-theme-btn').click(); await p.locator('.v-side .v-help-tip-btn').first().hover(); }),
  state('encours-1440', [1440, 900], open, '&scene=encours'),
  state('sauvegarde-active-1440', [1440, 900], async (p) => { await p.locator('.v-tabs button').nth(1).click(); await p.locator('.v-backup select').first().selectOption({ index: 1 }); await p.locator('.v-backup-save').click(); await p.waitForSelector('.v-backup-on'); }),
  state('allemand-1280', [1280, 720], open, '&lang=de'),
  state('sauvegarde-1440', [1440, 900], async (p) => { await p.locator('.v-tabs button').nth(1).click(); }),
]);
await browser.close();
server.close();
