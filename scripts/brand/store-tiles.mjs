#!/usr/bin/env node
/**
 * Images promotionnelles des stores, sans transparence (exigé par Chrome) :
 *   store-tile-440x280.jpg    petite tuile (Chrome, Edge)
 *   store-marquee-1400x560.jpg bannière (Chrome, Edge)
 *
 * La petite tuile s'affiche à moitié taille dans les résultats : un nom, une
 * phrase, rien d'autre. Texte anglais seulement, Chrome n'en accepte qu'une.
 *
 * Usage : node scripts/brand/store-tiles.mjs
 */
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'docs', 'brand');
const b64 = async (p) => `data:image/png;base64,${(await readFile(p)).toString('base64')}`;
const icon = await b64(join(root, 'src', 'assets', 'icon-128.png'));
const shot = await b64(join(root, 'docs', 'screenshots', 'en', 'overlay.png'));
const FONT = '-apple-system, "SF Pro Display", "Segoe UI", Inter, sans-serif';

const tile = `<style>*{box-sizing:border-box;margin:0}body{width:440px;height:280px;background:#1b1530;color:#f4f0ff;font-family:${FONT};
  display:flex;flex-direction:column;justify-content:center;padding:0 36px}
  img{width:72px;height:72px;image-rendering:pixelated;margin-bottom:18px}
  h1{font-size:44px;line-height:1;font-weight:800;letter-spacing:-.03em}
  p{margin-top:12px;font-size:21px;line-height:1.3;color:#cfc6ea}</style>
  <img src="${icon}"><h1>Vespry</h1><p>Export and backup your Discord chats</p>`;

const marquee = `<style>*{box-sizing:border-box;margin:0}body{width:1400px;height:560px;background:#1b1530;color:#f4f0ff;font-family:${FONT};overflow:hidden;position:relative}
  .t{position:absolute;left:80px;top:128px;width:470px}
  .t img{width:84px;height:84px;image-rendering:pixelated;margin-bottom:26px}
  h1{font-size:62px;line-height:1.02;font-weight:800;letter-spacing:-.03em}
  p{margin-top:20px;font-size:23px;line-height:1.42;color:#cfc6ea}
  /* Recadrage sur le panneau : la capture porte un fond flou autour. */
  .s{position:absolute;left:620px;top:56px;width:1000px;height:656px;border-radius:12px;background:url(${shot}) -82px -36px/1164px auto no-repeat}</style>
  <div class="t"><img src="${icon}"><h1>Keep your Discord history</h1><p>Servers, channels and DMs, saved to a file on your own computer.</p></div><div class="s"></div>`;

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROME || undefined });
for (const [name, html, width, height] of [
  ['store-tile-440x280.jpg', tile, 440, 280],
  ['store-marquee-1400x560.jpg', marquee, 1400, 560],
]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.screenshot({ path: join(out, name), type: 'jpeg', quality: 95 });
  console.log('  ✓', name);
}
await browser.close();
