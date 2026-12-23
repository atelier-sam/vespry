#!/usr/bin/env node
/**
 * La VRAIE interface de Vespry, photographiée état par état pour la vidéo.
 *
 * Pourquoi pas un film de l'écran : en rendu logiciel, `ffmpeg x11grab` n'attrapait que 23 images
 * distinctes sur 207 (saccades), et tout zoom devenait flou. Ici chaque état du vrai overlay est une
 * image nette (échelle 2), découpée sur la fenêtre ; Remotion les enchaîne image par image, bouge la
 * caméra et dessine la souris d'après les positions mesurées dans la page.
 *
 * Sortie : video/public/ui/<en|fr>/*.png (hors git)
 * Mesures : video/src/ui/<en|fr>.json (dans git, importé par les scènes)
 *   { win: {w,h}, rects: { <nom>: [x,y,w,h] }, run: [[messages, …]], resume: […], … } en pixels CSS de la fenêtre.
 *
 * Usage (Unraid, image video/capture/Dockerfile) : node video/capture/stills.mjs [en-US,fr-FR] [pick,run,…]
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const locales = (process.argv[2] ?? 'en-US,fr-FR').split(',');
const only = process.argv[3]?.split(',');
const want = (n) => !only || only.includes(n);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

/** Salons du run de démonstration : fin de chacun, en messages cumulés (voir FILM_CHANNELS du harnais). */
const ENDS = [1204, 3514, 6000, 12480];
const AT_CRASH = 3904;

/** Paliers de `from` à `to` par `step`, en s'arrêtant pile à la fin de chaque salon. */
const steps = (from, to, step) => {
  const out = [];
  for (let m = from; m < to;) {
    m = Math.min(to, m + step, ...ENDS.filter((e) => e > m));
    out.push([m, ENDS.filter((e) => e <= m).length]);
  }
  return out;
};

const CSS = `
  /* Dans Discord, l'overlay hérite de « gg sans » (propriétaire, absente ici) : Mona Sans en est proche, Arial non. */
  @font-face { font-family: "gg sans"; src: url(/font/mona-sans-latin.woff2) format("woff2"); font-weight: 200 900; }
`;

async function shoot(locale) {
  const lang = locale.slice(0, 2);
  const out = join(root, 'video/public/ui', lang);
  await mkdir(out, { recursive: true });
  const media = JSON.parse(await readFile(join(root, 'scripts/demo/dist', `media-${lang}.json`), 'utf8'));
  const version = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).version;
  const server = createServer(async (q, r) => {
    try {
      const u = decodeURIComponent(q.url.split('?')[0]);
      const f = u.startsWith('/demo/') ? join(root, 'site/public/demo', lang, u.slice(6))
        : u.startsWith('/font/') ? join(root, 'video/public/fonts', u.slice(6))
          : join(root, 'scripts/screenshots/dist', u);
      const buf = await readFile(f);
      r.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' });
      r.end(buf);
    } catch { r.writeHead(404); r.end(); }
  });
  await new Promise((ok) => server.listen(0, ok));
  const base = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch({ env: { ...process.env, LANGUAGE: locale.replace('-', '_'), LANG: `${locale.replace('-', '_')}.UTF-8` }, args: [`--lang=${locale}`, '--font-render-hinting=none'] /* sinon les lettres s'espacent mal */ });
  const jsonPath = join(root, 'video/src/ui', `${lang}.json`);
  await mkdir(dirname(jsonPath), { recursive: true });
  const data = only ? JSON.parse(await readFile(jsonPath, 'utf8').catch(() => '{}')) : {};
  data.rects ??= {};

  const open = async (scene, height = 900) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height }, deviceScaleFactor: 2, locale, reducedMotion: 'reduce', colorScheme: 'dark' });
    await ctx.route(/^https:\/\//, (route) => {
      const file = media[route.request().url().split('?')[0]];
      return file ? route.fulfill({ path: join(root, 'scripts/demo/media', file) }) : route.abort();
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log(lang, 'ERREUR', e.message));
    await page.goto(`${base}/harness.html?v=${version}&scene=film${scene}`);
    await page.addStyleTag({ content: CSS });
    await page.waitForSelector('.v-crow', { timeout: 15_000 });
    // Le flou du fond n'est pas dans l'image (découpe sur la fenêtre) et coûte tout le temps de rendu.
    await page.evaluate(() => {
      const st = document.createElement('style');
      st.textContent = '* { backdrop-filter: none !important; }';
      document.getElementById('vespry-overlay-host').shadowRoot.append(st);
      return document.fonts.ready;
    });
    await page.evaluate(() => Promise.all([500, 600, 700, 800].map((w) => document.fonts.load(`${w} 16px "gg sans"`))));
    // La fenêtre plafonne à 780 px : pour l'historique entier, on l'étire au-delà de ce que ferait la poignée.
    if (height > 900) await page.locator('.v-frame').evaluate((el, h) => { for (const e of [el, el.querySelector('.v-win')]) if (e) { e.style.setProperty('height', `${h}px`, 'important'); e.style.setProperty('max-height', 'none', 'important'); } el.style.setProperty('top', '20px', 'important'); }, height - 40);
    const f = await page.locator('.v-frame').boundingBox();
    const snap = (name) => page.screenshot({ path: join(out, `${name}.png`), clip: f, animations: 'disabled', caret: 'hide' });
    const rect = async (name, loc) => {
      const b = await loc.boundingBox();
      if (!b) throw new Error(`${name} : sans boîte`);
      data.rects[name] = [b.x - f.x, b.y - f.y, b.width, b.height].map((v) => Math.round(v * 10) / 10);
    };
    return { ctx, page, f, snap, rect };
  };
  const names = lang === 'fr' ? ['croquis', 'animation', 'musique', 'général'] : ['sketches', 'animation', 'music', 'general'];
  const row = (p, n) => p.locator('.v-crow', { hasText: n }).first();

  if (want('history')) {
    // Fenêtre très haute : tout l'historique du salon tient sur une image, la vidéo le fait défiler.
    const { ctx, page, f, snap, rect } = await open('', 3000);
    await row(page, names[0]).click();
    await page.waitForSelector('.v-msg');
    await page.waitForTimeout(600);
    await snap('history');
    await rect('history.list', page.locator('.v-msg').first().locator('..'));
    data.history = { h: f.height, msgs: await page.locator('.v-msg').evaluateAll((els, [fx, fy]) => els.map((e) => { const b = e.getBoundingClientRect(); return { rect: [b.x - fx, b.y - fy, b.width, b.height].map(Math.round) }; }), [f.x, f.y]) };
    await ctx.close();
  }
  if (want('pick')) {
    const { ctx, page, f, snap, rect } = await open('');
    data.win = { w: f.width, h: f.height };
    await row(page, names[0]).click();
    await page.waitForSelector('.v-msg');
    await page.waitForTimeout(400);
    await page.mouse.move(700, 5);
    await snap('pick-0');
    for (const [i, n] of names.entries()) {
      const box = row(page, n).locator('.v-cbx');
      await rect(`tick${i}`, box);
      await box.click();
      await page.waitForTimeout(150);
      await snap(`pick-${i + 1}`);
    }
    await rect('formats', page.locator('.v-mchip', { hasText: 'HTML' }).first().locator('..'));
    for (const [i, fmt] of ['JSON', 'CSV'].entries()) {
      const chip = page.locator('.v-mchip', { hasText: fmt }).first();
      await rect(`fmt${i}`, chip);
      await chip.click();
      await page.waitForTimeout(150);
      await snap(`pick-${5 + i}`);
    }
    await rect('launch', page.locator('.v-tuto-launch'));
    await page.locator('.v-tuto-launch').hover();
    await snap('pick-7');
    await page.locator('.v-tuto-launch').click();
    await page.waitForSelector('.v-task');
    await page.waitForTimeout(300);
    await rect('task', page.locator('.v-task').last());
    await snap('pick-8');
    await ctx.close();
  }
  if (want('run')) {
    const { ctx, page, snap, rect } = await open('');
    for (const n of names) await row(page, n).locator('.v-cbx').click();
    await page.locator('.v-tuto-launch').click();
    await page.waitForSelector('.v-task');
    await row(page, names[0]).click();
    await page.waitForSelector('.v-msg');
    await page.locator('.v-task .v-exp').last().click();
    await page.waitForSelector('.v-console');
    await rect('task.open', page.locator('.v-task').last());
    await rect('console', page.locator('.v-console'));
    const go = async (prefix, list, first) => {
      const seen = [];
      let i = 0;
      if (first) { await first(); await snap(`${prefix}-0`); seen.push(first === start ? 0 : AT_CRASH); i = 1; }
      for (const [m, done] of list) {
        await page.evaluate(([a, b]) => { window.__film.progress(a, b); }, [m, done]);
        await page.waitForTimeout(40);
        await page.evaluate(() => { const c = document.getElementById('vespry-overlay-host').shadowRoot.querySelector('.v-console'); if (c) c.scrollTop = c.scrollHeight; });
        await snap(`${prefix}-${i}`);
        seen.push(m); i += 1;
      }
      return seen;
    };
    const start = async () => {};
    data.run = await go('run', steps(0, AT_CRASH, 115), start);
    data.resume = await go('resume', steps(AT_CRASH, 12480, 230), async () => {
      await page.evaluate(() => { window.__film.reopen(); });
      await page.waitForTimeout(80);
      await page.evaluate(() => { const c = document.getElementById('vespry-overlay-host').shadowRoot.querySelector('.v-console'); if (c) c.scrollTop = c.scrollHeight; });
    });
    await page.evaluate(() => { window.__film.finish(); });
    await page.waitForSelector('.v-dl');
    await page.waitForTimeout(100);
    await page.evaluate(() => { const c = document.getElementById('vespry-overlay-host').shadowRoot.querySelector('.v-console'); if (c) c.scrollTop = c.scrollHeight; });
    await rect('download', page.locator('.v-dl').last());
    await rect('task.done', page.locator('.v-task').last());
    await snap('done');
    await ctx.close();
  }
  if (want('backup')) {
    const { ctx, page, snap, rect } = await open('');
    await rect('tab', page.locator('.v-tabs button').nth(1));
    await snap('backup-0');
    await page.locator('.v-tabs button').nth(1).click();
    await page.waitForSelector('.v-backup select');
    await page.waitForTimeout(200);
    await rect('backup', page.locator('.v-backup'));
    await rect('backup.server', page.locator('.v-backup select').first());
    await snap('backup-1');
    await page.locator('.v-backup select').first().selectOption({ index: 1 });
    await page.waitForTimeout(150);
    await snap('backup-2');
    await rect('backup.seg', page.locator('.v-seg button').first());
    await page.locator('.v-seg button').first().click();
    await page.waitForTimeout(150);
    await snap('backup-3');
    await rect('backup.save', page.locator('.v-backup-save'));
    await page.locator('.v-backup-save').click();
    await page.waitForSelector('.v-backup-on');
    await page.waitForTimeout(200);
    await rect('backup.on', page.locator('.v-backup-on').first());
    await snap('backup-4');
    await ctx.close();
  }
  if (want('export')) {
    // Le vrai fichier HTML écrit par Vespry (export de démonstration du site), en entier.
    const ctx = await browser.newContext({ viewport: { width: 940, height: 860 }, deviceScaleFactor: 2, colorScheme: 'dark', reducedMotion: 'reduce', locale });
    const page = await ctx.newPage();
    await page.goto(`${base}/demo/html/${names[0]}.html`);
    await page.waitForTimeout(800);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    data.export = { w: 940, h: Math.min(h, 5200) };
    await page.setViewportSize({ width: 940, height: data.export.h });
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(out, 'export.png'), animations: 'disabled' });
    await ctx.close();
  }
  await writeFile(jsonPath, JSON.stringify(data, null, 1));
  console.log(lang, JSON.stringify(data));
  await browser.close();
  server.close();
}

const t0 = Date.now();
for (const l of locales) await shoot(l);
console.log(`${Math.round((Date.now() - t0) / 1000)} s`);
