import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:https';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';
import { cdnHosts, channel, discord, discordApi, discordPage, dm, eventually, formats, group, png, token } from './fixture.mjs';

export { movingWorld, channel, content, dm, eventually, formats, group, guild, thread, user } from './fixture.mjs';

async function serveCdn(dir, handle) {
  const keyPath = join(dir, 'cdn.key');
  const certPath = join(dir, 'cdn.pem');
  // Clé éphémère créée uniquement pour le serveur de test local.
  execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1',
    '-nodes', '-days', '1', '-subj', '/CN=cdn.discordapp.com', '-keyout', keyPath, '-out', certPath],
  { stdio: 'ignore' });
  const [key, cert] = await Promise.all([readFile(keyPath), readFile(certPath)]);
  await rm(keyPath);
  const spki = new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'der' });
  const fingerprint = createHash('sha256').update(spki).digest('base64');
  // Playwright ne route pas le document offscreen (target Chromium « other »).
  // Le DNS du navigateur redirige donc le CDN vers ce serveur HTTPS local.
  const server = createServer({ key, cert }, async (req, res) => {
    const host = req.headers.host;
    if (!cdnHosts.includes(host) || req.method !== 'GET' || req.headers.authorization) {
      res.writeHead(400).end();
      return;
    }
    try {
      const fixture = await handle(new URL(req.url, `https://${host}`));
      if (fixture === 'hang') return;
      if (fixture?.stream) {
        res.writeHead(200, { 'Content-Type': 'video/mp4', 'Access-Control-Allow-Origin': '*' });
        for await (const chunk of fixture.stream) {
          if (res.destroyed) return;
          res.write(chunk);
        }
        res.end();
        return;
      }
      const { status = 200, contentType = 'image/png', body = png } = fixture ?? {};
      res.writeHead(status, { 'Content-Type': contentType, 'Access-Control-Allow-Origin': '*' }).end(body);
    } catch (error) {
      res.destroy(error);
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { server, fingerprint, port: server.address().port };
}

async function makeListener(dir, mode) {
  await mkdir(dir);
  await writeFile(join(dir, 'manifest.json'), JSON.stringify({
    manifest_version: 3, name: 'Vespry filename fixture', version: '1.0',
    background: { service_worker: 'listener.js' }, permissions: ['downloads', 'storage'],
  }));
  await writeFile(join(dir, 'listener.js'), `
    chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
      chrome.storage.local.set({ seen: { mime: item.mime, filename: item.filename } });
      if (${JSON.stringify(mode)} === 'force-txt') suggest({ filename: 'fixture.txt' });
      else suggest();
    });`);
}

export async function openFixture(t, {
  size = 4, video = false, extraMedia = 0, extraChannels = [], listener, cdnDelay = 0, beforeMessages, cdnResponse, world,
} = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'vespry-e2e-'));
  const downloads = join(dir, 'downloads');
  const profile = join(dir, 'profile');
  let ctx;
  let cdnServer;
  t.after(async () => {
    try {
      await ctx?.close();
    } finally {
      cdnServer?.closeAllConnections();
      if (cdnServer) await new Promise((resolve) => cdnServer.close(resolve));
      await rm(dir, { recursive: true, force: true });
    }
  });
  await mkdir(downloads);
  await mkdir(join(profile, 'Default'), { recursive: true });
  await writeFile(join(profile, 'Default', 'Preferences'), JSON.stringify({
    download: { default_directory: downloads, prompt_for_download: false, directory_upgrade: true },
  }));
  const extensions = [resolve(process.env.VESPRY_E2E_DIST ?? 'dist-e2e')];
  if (listener) {
    const path = join(dir, 'listener');
    await makeListener(path, listener);
    extensions.push(path);
  }
  const api = [];
  const cdn = [];
  const unexpected = [];
  let activeCdn = 0;
  let peakCdn = 0;
  const fixtureCdn = await serveCdn(dir, async (url) => {
    cdn.push(url.pathname);
    activeCdn += 1;
    peakCdn = Math.max(peakCdn, activeCdn);
    try {
      if (cdnDelay) await sleep(cdnDelay);
      return await cdnResponse?.(url);
    } finally {
      activeCdn -= 1;
    }
  });
  cdnServer = fixtureCdn.server;
  const mappings = cdnHosts.map((host) => `MAP ${host} 127.0.0.1:${fixtureCdn.port}`);
  ctx = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true, acceptDownloads: true, locale: 'en-US',
    viewport: { width: 1440, height: 960 },
    args: [
      `--disable-extensions-except=${extensions.join(',')}`,
      `--load-extension=${extensions.join(',')}`,
      `--host-resolver-rules=${mappings.join(',')}, MAP * ~NOTFOUND`,
      `--ignore-certificate-errors-spki-list=${fixtureCdn.fingerprint}`,
      '--disable-background-networking',
      '--no-proxy-server',
    ],
  });
  const handle = discordApi({ size, video, extraMedia, extraChannels, beforeMessages, world, api, unexpected });
  await ctx.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (!['http:', 'https:'].includes(url.protocol)) return route.continue();
    if (cdnHosts.includes(url.hostname)) return route.continue();
    if (url.origin !== discord) return route.abort();
    if (url.pathname.startsWith('/channels/')) {
      return route.fulfill({ contentType: 'text/html', body: discordPage });
    }
    await route.fulfill(await handle(url, req.method(), req.headers().authorization));
  });
  t.after(() => assert.deepEqual(unexpected, [], 'routes Discord prévues par le banc'));

  const isVespry = (worker) => worker.url().endsWith('/service-worker-loader.js');
  const sw = ctx.serviceWorkers().find(isVespry)
    ?? await ctx.waitForEvent('serviceworker', { predicate: isVespry, timeout: 10_000 });
  await sw.evaluate(() => chrome.storage.local.set({ 'vespry.tosAcked': true, 'vespry.tutoCompleted': true }));
  const cdp = await ctx.newCDPSession(ctx.pages()[0] ?? await ctx.newPage());
  // Le delegate DevTools « allow » contourne le choix de nom par Chrome
  // (et onDeterminingFilename). Revenir au téléchargement natif du profil.
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'default' });
  await cdp.detach();
  const open = async () => {
    const page = await ctx.newPage();
    await page.goto(`${discord}/channels/@me`);
    await page.locator('#vespry-launch-btn').waitFor();
    await page.evaluate(async (auth) => {
      await fetch('/api/v9/fixture', {
        headers: { authorization: auth, 'x-super-properties': 'fixture-properties' },
      });
    }, token);
    await page.locator('#vespry-launch-btn').click();
    await page.locator('.v-crow').filter({ hasText: channel.name }).waitFor();
    return page;
  };

  return {
    ctx, sw, api, cdn, dir, open, get peakCdn() { return peakCdn; },
    async download(task, timeout = 20_000) {
      const current = () => sw.evaluate(() => chrome.downloads.search({}));
      const known = new Set((await current()).map((item) => item.id));
      await task.getByRole('button', { name: 'Download .zip', exact: true }).click({ timeout });
      const item = await eventually(async () => {
        const next = (await current()).find((entry) => !known.has(entry.id));
        assert.notEqual(next?.state, 'interrupted', next?.error);
        return next?.state === 'complete' && next;
      }, 'fichier téléchargé');
      return { item, filename: basename(item.filename), bytes: await readFile(item.filename) };
    },
  };
}

export async function selectFormat(page, wanted) {
  for (const [format, label] of Object.entries(formats)) {
    const chip = page.getByText(label, { exact: true }).and(page.locator('.v-mchip'));
    const on = (await chip.getAttribute('class')).split(' ').includes('on');
    if (on !== wanted.includes(format)) await chip.click();
  }
}

/** Déplie un groupe de réglages : filters, file ou pace. */
export async function openGroup(page, name) {
  await page.locator(`.v-group[data-group=${name}]:not([open]) > summary`).click();
}

export async function prepare(page, { target = channel, wanted = ['html'], advanced = true, includeThreads = false } = {}) {
  if ([dm, group].includes(target)) await page.locator('.v-sic').first().click();
  if (advanced && !includeThreads) {
    await openGroup(page, 'filters');
    await page.getByText('Include threads', { exact: true }).click();
  }
  const row = page.locator('.v-crow').filter({ hasText: target.name ?? target.recipients[0].username });
  await row.locator('.v-cbx').click();
  await selectFormat(page, wanted);
}

export async function start(page) {
  await page.locator('.v-tuto-launch').click();
  const task = page.locator('.v-task').first();
  await task.waitFor();
  return task;
}
