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

export const guild = { id: '1100000000000000001', name: 'Étude 🐾 / v1.2. ' };
export const user = { id: '1100000000000000002', username: 'Compte fictif' };
export const channel = { id: '1100000000000000003', type: 0, name: 'étage / croquis.v2 🐾', guild_id: guild.id };
export const thread = { id: '1100000000000000004', type: 11, name: 'fil / révision.2', parent_id: channel.id, guild_id: guild.id };
export const dm = { id: '1100000000000000005', type: 1, recipients: [{ id: '1100000000000000006', username: 'Émile / N. 🐾' }] };
export const group = { id: '1100000000000000007', type: 3, name: 'Groupe 🐾 / v2.', recipients: dm.recipients };
const token = `${Buffer.from(user.id).toString('base64url')}.fixture.${'x'.repeat(40)}`;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a530AAAAASUVORK5CYII=', 'base64');
const emojiId = '1100000000000000008';
const discord = 'https://discord.com';
const cdnHosts = ['cdn.discordapp.com', 'media.discordapp.net'];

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
export const formats = { html: 'HTML', json: 'JSON', csv: 'CSV', txt: 'Text' };

export const content = (n) => `Message ${n} — café, "citation" <:fixture:${emojiId}>`;

export async function eventually(fn, label, timeout = 15_000) {
  const end = Date.now() + timeout;
  do {
    const value = await fn();
    if (value) return value;
    await sleep(50);
  } while (Date.now() < end);
  throw new Error(`Délai dépassé : ${label}`);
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
  size = 4, video = false, extraMedia = 0, extraChannels = [], listener, cdnDelay = 0, beforeMessages, cdnResponse,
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
  const messages = (id) => Array.from({ length: size }, (_, i) => {
    const n = size - i;
    const author = n % 3;
    return {
      id: String(310000000000000000n + BigInt(n)), channel_id: id,
      guild_id: [dm.id, group.id].includes(id) ? undefined : guild.id,
      timestamp: new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString(),
      type: 0, author: {
        id: String(320000000000000000n + BigInt(author)),
        username: `Auteur ${author}`, avatar: `image${author}`,
      },
      content: content(n), attachments: n === size ? [{
        id: '1100000000000000009', filename: video ? 'video.mp4' : 'preuve.png', size: video ? 9216 : png.length,
        content_type: video ? 'video/mp4' : 'image/png',
        url: 'https://cdn.discordapp.com/attachments/fixture/' + (video ? 'video.mp4' : 'preuve.png'),
      }] : [],
      // Deux hôtes pour que la limite HTTP/1.1 par origine de Chromium
      // ne masque pas un septième téléchargement simultané du moteur.
      embeds: n === size ? Array.from({ length: extraMedia }, (_, i) => ({
        image: { url: `https://${cdnHosts[i % 2]}/attachments/fixture/extra-${i}.png` },
      })) : [], mentions: [], mention_roles: [], pinned: false,
      ...(id === channel.id && extraChannels.includes(thread) && n === size ? { thread } : {}),
    };
  });

  await ctx.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (!['http:', 'https:'].includes(url.protocol)) return route.continue();
    if (cdnHosts.includes(url.hostname)) return route.continue();
    if (url.origin !== discord) return route.abort();
    if (url.pathname.startsWith('/channels/')) {
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Discord fictif</title>' });
    }
    const path = url.pathname.replace(/^\/api\/v\d+/, '');
    if (path === '/fixture') return route.fulfill({ json: {} });
    api.push(path + url.search);
    assert.equal(req.method(), 'GET');
    assert.equal(req.headers().authorization, token);
    let response;
    const match = /^\/channels\/([^/]+)\/messages$/.exec(path);
    if (match) {
      response = await beforeMessages?.(url, match[1]);
      if (response === undefined) {
        const before = url.searchParams.get('before');
        response = { json: messages(match[1]).filter((m) => !before || m.id < before).slice(0, 100) };
      }
    } else if (path === '/users/@me') response = { json: user };
    else if (path === '/users/@me/guilds') response = { json: [guild] };
    else if (path === '/users/@me/channels') response = { json: [dm, group] };
    else if (path === `/guilds/${guild.id}/channels`) response = { json: [channel, ...extraChannels.filter((c) => c !== thread)] };
    else if (path.endsWith('/messages/search')) response = { json: { total_results: size } };
    else if (path.endsWith('/threads/search')) response = { json: { threads: [], has_more: false, total_results: 0 } };
    else {
      unexpected.push(path);
      response = { status: 501, json: { message: 'Route absente du banc' } };
    }
    await route.fulfill(response);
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
