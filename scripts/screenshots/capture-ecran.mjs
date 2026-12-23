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

async function state(name, [width, height], act, scene = '', lang = locale) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: lang, reducedMotion: 'reduce', colorScheme: 'dark' });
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
  // Les fonds flous coûtent cher en rendu logiciel : on attend la fin des transitions, pas un délai.
  await page.evaluate(() => Promise.all(document.getElementById('vespry-overlay-host').shadowRoot.getAnimations()
    .filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
  await page.waitForTimeout(300);
  // Débordements horizontaux : le défaut qui suit toujours un texte agrandi.
  const wide = await page.evaluate(() => [...document.getElementById('vespry-overlay-host').shadowRoot.querySelectorAll('.v-win *')]
    .filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).overflowX === 'visible' && getComputedStyle(e).display !== 'inline')
    .map((e) => `${e.className}:${e.scrollWidth - e.clientWidth}`).slice(0, 8));
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log(name, wide.join(' ') || 'ok', errors.join(' | '));
  await ctx.close();
}
const open = async (p) => { await p.locator('.v-crow').nth(1).click(); await p.waitForSelector('.v-msg'); await p.locator('.v-crow .v-cbx').nth(1).click(); };
// « Refaire automatiquement » choisi, puis la page de sauvegarde dans chacun de ses états.
const program = async (p) => { await open(p); await p.locator('.v-crow .v-cbx').nth(2).click(); await p.locator('.v-again [role=radio]').nth(1).click(); };
const backup = async (p, { missing = 0, problem, late }) => {
  await program(p);
  await p.locator('.v-tuto-launch').click();
  await p.waitForTimeout(300);
  await p.evaluate(async ([n, issue, overdue]) => {
    const s = (await chrome.storage.local.get('vespry.scheduled'))['vespry.scheduled'];
    const back = overdue ? 26 * 3_600_000 : 5 * 3_600_000;
    await chrome.storage.local.set({ 'vespry.scheduled': {
      ...s, startedAt: Date.now() - back, lastFiredAt: Date.now() - back,
      ...(overdue && { startedAt: Date.now() - back - 3_600_000 }),
      ...(n && { missing: s.channels.slice(-n).map((c) => c.id) }), ...(issue && { problem: issue, lastAttemptAt: Date.now() }),
    } });
  }, [missing, problem, late]);
  await p.locator('.v-tabs button').nth(1).click();
  await p.waitForSelector('.v-backup-on');
};
const states = [
  () => state('salon-1440', [1440, 900], open),
  () => state('salon-1280', [1280, 720], open),
  () => state('salon-1920', [1920, 1080], open),
  // Tire le coin bas droit : la fenêtre doit suivre le pointeur et garder sa taille au rechargement.
  () => state('tiree-1920', [1920, 1080], async (p) => {
    await open(p);
    const box = () => p.locator('.v-frame').boundingBox();
    const drag = async (sel, dx, dy) => {
      const b = await p.locator(sel).boundingBox(); const x = b.x + b.width / 2; const y = b.y + b.height / 2;
      await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx, y + dy, { steps: 5 }); await p.mouse.up();
    };
    const a = await box(); await drag('.v-rz-se', 200, 80); const b = await box();
    if (Math.round(b.width - a.width) !== 400 || Math.round(b.height - a.height) !== 160) throw new Error(`coin : ${JSON.stringify([a, b])}`);
    await drag('.v-rz-w', 900, 0); const c = await box();
    if (c.width !== 940) throw new Error(`minimum : ${c.width}`);
    await p.screenshot({ path: join(out, 'minimum-1920.png') });
    await p.locator('.v-rz-e').dblclick(); const d = await box();
    if (d.width !== a.width || d.height !== a.height) throw new Error('double-clic');
    await p.locator('.v-rz-se').focus(); await p.keyboard.press('ArrowRight'); const e = await box();
    if (e.width !== a.width + 40) throw new Error('clavier');
    await drag('.v-rz-se', 260, 90);
  }),
  () => state('groupes-1440', [1440, 1000], async (p) => { await open(p); for (const g of ['filters', 'file']) await p.locator(`.v-group[data-group=${g}] > summary`).click(); }),
  () => state('aide-clair-1440', [1440, 900], async (p) => { await open(p); for (let i = 0; i < 1; i += 1) await p.locator('.v-theme-btn').click(); await p.locator('.v-side .v-help-tip-btn').first().hover(); }),
  () => state('encours-1440', [1440, 900], open, '&scene=encours'),
  () => state('programmer-1440', [1440, 900], async (p) => { await program(p); }),
  () => state('programmer-allemand-1280', [1280, 720], program, '', 'de-DE'),
  () => state('sauvegarde-active-1440', [1440, 900], (p) => backup(p, {})),
  () => state('sauvegarde-salon-1440', [1440, 900], (p) => backup(p, { missing: 1 })),
  () => state('sauvegarde-serveur-1440', [1440, 900], (p) => backup(p, { problem: 'gone' })),
  () => state('sauvegarde-attente-1440', [1440, 900], (p) => backup(p, { late: true })),
  () => state('sauvegarde-refus-allemand-1280', [1280, 720], (p) => backup(p, { problem: 'refused', missing: 1 }), '', 'de-DE'),
  () => state('sauvegarde-clair-1440', [1440, 900], async (p) => { await p.locator('.v-theme-btn').click(); await backup(p, { missing: 1 }); }),
  () => state('allemand-1280', [1280, 720], open, '', 'de-DE'),
  () => state('sauvegarde-1440', [1440, 900], async (p) => { await p.locator('.v-tabs button').nth(1).click(); }),
];
// 3e argument : ne garder que certains états, par leur nom (ex. « sauvegarde|programmer »).
const only = process.argv[4] && new RegExp(process.argv[4]);
if (only) states.splice(0, states.length, ...states.filter((s) => only.test(String(s))));
const next = async () => { for (let job = states.shift(); job; job = states.shift()) await job(); };
await Promise.all([next(), next(), next()]);
await browser.close();
server.close();
