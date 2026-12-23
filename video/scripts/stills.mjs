#!/usr/bin/env node
/** Images fixes de relecture : node scripts/stills.mjs <Intro-en|Intro-fr> <image,image,…>. Le lot doit être construit (out/bundle). */
import { renderStill, selectComposition, openBrowser } from '@remotion/renderer';
const [id = 'Intro-en', list = ''] = process.argv.slice(2);
const browser = await openBrowser('chrome');
const composition = await selectComposition({ serveUrl: 'out/bundle', id, puppeteerInstance: browser });
const frames = list.split(',').map(Number);
const work = async () => { for (let f = frames.shift(); f !== undefined; f = frames.shift()) await renderStill({ composition, serveUrl: 'out/bundle', frame: f, scale: 0.5, imageFormat: 'jpeg', output: `out/stills/${id}-${String(f).padStart(4, '0')}.jpg`, puppeteerInstance: browser }); };
await Promise.all([work(), work(), work()]);
await browser.close({ silent: true });
