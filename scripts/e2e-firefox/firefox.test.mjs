import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import test, { after, before } from 'node:test';
import { extractHtml, formattedFiles, inspectMessages, inspectZip } from '../e2e/archive.mjs';
import { channel, cleanupWorld, discord, eventually, formats, guild, movingWorld } from '../e2e/fixture.mjs';
import { localDiscord } from './discord.mjs';
import { results, session, startDriver } from './driver.mjs';

let server;
let stopDriver;
let dir;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'vespry-firefox-'));
  server = await localDiscord(dir);
  stopDriver = await startDriver();
});
after(async () => {
  await stopDriver?.();
  await server?.close();
  if (dir) await rm(dir, { recursive: true, force: true });
});

const discordUrl = `${discord}/channels/@me`;
const messagePath = `/channels/${channel.id}/messages?`;
const messageRequests = (fixture) => fixture.api.filter((request) => request.startsWith(messagePath));

async function setup(t, options) {
  const discordFixture = server.fixture(options);
  const downloads = await mkdtemp(join(dir, 'downloads-'));
  const browser = await session(downloads);
  t.after(async () => {
    await browser.close();
    assert.deepEqual(discordFixture.errors, [], 'requêtes acceptées par le faux Discord');
    assert.deepEqual(discordFixture.unexpected, [], 'routes prévues par le banc');
  });
  const origin = await browser.install();
  const control = await browser.call('/window');
  await browser.goto(new URL('src/popup/popup.html', origin).href);

  const reply = async (script, ...args) => {
    const value = await browser.asyncJs(`
      const done = arguments[arguments.length - 1];
      (${script})(...Array.from(arguments).slice(0, -1)).then(
        (result) => done({ result }), (error) => done({ error: String(error) })
      );
    `, ...args);
    assert.ok(!value.error, value.error);
    return value.result;
  };

  // Seul le tutoriel est préconfiguré. Les interactions métier passent par l'interface.
  await reply(async () => chrome.storage.local.set({
    'vespry.tosAcked': true, 'vespry.tutoCompleted': true,
  }));

  async function openDiscord(reload = false) {
    if (reload) await browser.call('/refresh', {});
    else await browser.goto(discordUrl);
    assert.equal(await browser.js('return document.title'), 'Discord fictif');
    await browser.element('#vespry-launch-btn');
    await browser.press('#client-activity');
    const client = await eventually(() => browser.js(`
      const { fixtureOk, vespryBridge, vespryPosted } = document.body.dataset;
      return fixtureOk && { fixtureOk, vespryBridge, vespryPosted };
    `), 'requête du client Discord fictif');
    assert.equal(client.fixtureOk, 'true');
    await browser.press('#vespry-launch-btn');
    try {
      await browser.element('.v-crow', channel.name);
    } catch (error) {
      const overlay = await browser.js(`
        return document.querySelector('#vespry-overlay-host')?.shadowRoot
          .querySelector('.v-win')?.innerText;
      `);
      const capture = Buffer.from(await browser.call('/screenshot'), 'base64');
      await writeFile(join(results, 'session-indetectee.png'), capture);
      throw new Error(`Salon fictif absent. Bridge MAIN : ${client.vespryBridge}, capture : ${client.vespryPosted}, requêtes API : ${discordFixture.api.length}. Panneau : ${overlay}`, { cause: error });
    }
  }

  return {
    ...browser, ...discordFixture, control, openDiscord, reply,
    async begin(format, beforeLaunch) {
      await browser.press('.v-group[data-group=filters]:not([open]) > summary');
      await browser.press('span', 'Include threads');
      const row = await browser.element('.v-crow', channel.name);
      await browser.press('.v-cbx', undefined, row);
      for (const [kind, label] of Object.entries(formats)) {
        const chip = await browser.element('.v-mchip', label);
        const on = await browser.js('return arguments[0].classList.contains("on")', chip);
        if (on !== (kind === format)) await browser.click(chip);
      }
      await beforeLaunch?.();
      await browser.press('.v-tuto-launch');
    },
    async download() {
      const tab = await browser.call('/window');
      await browser.press('.v-task button', 'Download .zip');
      await browser.switchTo(control);
      const item = await eventually(async () => {
        const [item] = await reply(async () => chrome.downloads.search({}));
        assert.notEqual(item?.state, 'interrupted', item?.error);
        return item?.state === 'complete' && item;
      }, 'téléchargement Firefox achevé');
      await browser.switchTo(tab);
      return { item, filename: basename(item.filename), bytes: await readFile(item.filename) };
    },
  };
}

test('Ménage : le .zip est enregistré par Firefox avant la première suppression', { timeout: 58_000 }, async (t) => {
  const world = cleanupWorld();
  const f = await setup(t, { override: (url, method) => world.handle(url, method) });
  await f.newTab();
  await f.openDiscord();
  await f.press('*', 'Cleanup');
  await f.press('.v-cbx', undefined, await f.element('.v-crow', channel.name));
  await f.press('button', 'Find my messages');
  await (await eventually(() => f.find('.v-side-foot .v-btn-danger'), 'liste trouvée', 30_000).then(f.click));
  assert.equal(world.deleted.length, 0);
  const input = await f.element('.v-modal-confirm-input');
  await f.call(`/element/${input['element-6066-11e4-a52e-4f735466cecf']}/value`, { text: 'DELETE' });
  await f.press('.v-modal-body .v-btn-danger');
  await eventually(() => world.deleted.length >= 1, 'première suppression', 30_000);
  await f.switchTo(f.control);
  const [zip] = await f.reply(async () => chrome.downloads.search({}));
  assert.equal(zip?.state, 'complete');
  // Firefox ne renseigne pas `endTime` : la dernière écriture du fichier en tient lieu.
  assert.ok((await stat(zip.filename)).mtimeMs <= world.firstDeleteAt, 'zip écrit avant la première suppression');
  // La copie s'ouvre et contient les messages qu'on est en train d'effacer.
  const files = await inspectZip({ filename: basename(zip.filename), item: zip, bytes: await readFile(zip.filename) });
  assert.ok([...files.keys()].some((name) => name.startsWith('html/')));
});

test('Export HTML : ZIP enregistré et images décodées par Firefox',{ timeout: 36_000 }, async (t) => {
  const f = await setup(t);
  await f.newTab();
  await f.openDiscord();
  await f.begin('html');
  const files = await inspectZip(await f.download());
  const [html] = formattedFiles(files, ['html'], 1)('html');
  assert.match(html, /^<!doctype html>/);
  for (let i = 1; i <= 4; i++) assert.ok(html.includes(`Message ${i} — café`));
  await f.goto(await extractHtml(join(dir, 'extracted'), files));
  const decoded = await f.reply(async () => {
    const images = [...document.querySelectorAll('img[src^="../"]')];
    for (const image of images) {
      image.loading = 'eager';
      await image.decode();
    }
    return { count: images.length, attachment: images.find((img) => img.src.endsWith('preuve.png'))?.naturalWidth };
  });
  assert.ok(decoded.count >= 2);
  assert.equal(decoded.attachment, 1);
});

test('Coupure de l’onglet, checkpoint à 100 et reprise jusqu’à 130 sans doublon', { timeout: 44_000 }, async (t) => {
  const media = Promise.withResolvers();
  const attachment = '/attachments/fixture/preuve.png';
  const f = await setup(t, {
    size: 130,
    beforeMedia: (path) => path === attachment ? media.promise : undefined,
  });
  await f.newTab();
  await f.openDiscord();
  await f.begin('json');
  // Retient le dernier fichier de la première page jusqu'à ce que l'onglet
  // soit fermé. La page suivante ne peut pas partir avant le checkpoint.
  try {
    await eventually(() => f.cdn.includes(attachment), 'première page en cours de persistance');
    await f.closeTab();
  } finally {
    media.resolve();
  }
  await f.switchTo(f.control);
  await eventually(async () => {
    const reply = await f.reply(async () => chrome.runtime.sendMessage({
      kind: 'vespry-command', command: { cmd: 'list-runs' },
    }));
    return reply?.runs?.some((run) => run.status === 'paused' && run.messageCount === 100);
  }, 'pause avec 100 messages en checkpoint');
  await f.newTab();
  await f.openDiscord();
  const files = await inspectZip(await f.download());
  inspectMessages(formattedFiles(files, ['json'], 1)('json')[0], channel.id, 130);
  const requests = messageRequests(f).map((path) => new URL(path, discord).searchParams.get('before'));
  assert.deepEqual(requests, [null, '310000000000000031']);
});

for (const [status, response, visible] of [
  [429, { retry_after: 300, message: 'Too many requests' }, /Discord is asking to slow down/],
  [401, { message: 'Unauthorized' }, /Discord session expired/],
]) {
  test(`HTTP ${status} : arrêt affiché, aucun téléchargement`, { timeout: 30_000 }, async (t) => {
    const f = await setup(t, { beforeMessages: () => ({ status, json: response }) });
    await f.newTab();
    await f.openDiscord();
    await f.begin('html');
    await f.element('.v-task span', 'PAUSED');
    await eventually(async () => visible.test(await f.js(`
      return document.querySelector('#vespry-overlay-host')?.shadowRoot
        .querySelector('[role=alert]')?.textContent ?? '';
    `)), `motif d'arrêt HTTP ${status}`);
    assert.equal(await f.find('.v-task button', 'Download .zip'), null);
    assert.equal(messageRequests(f).length, 1);
  });
}

test('Taille initiale, redimensionnement au coin et taille conservée après rechargement', { timeout: 32_000 }, async (t) => {
  const f = await setup(t);
  await f.newTab();
  await f.openDiscord();
  const size = () => f.js(`
    const { width, height } = document.querySelector('#vespry-overlay-host').shadowRoot
      .querySelector('.v-frame').getBoundingClientRect();
    return [width, height];
  `);
  assert.deepEqual(await size(), [1160, 780]);
  const corner = await f.element('.v-rz-se');
  const [x, y] = await f.js(`
    const { x, y, width, height } = arguments[0].getBoundingClientRect();
    return [Math.floor(x + width / 2), Math.floor(y + height / 2)];
  `, corner);
  await f.call('/actions', { actions: [{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: [
    { type: 'pointerMove', origin: 'viewport', x, y },
    { type: 'pointerDown', button: 0 },
    { type: 'pointerMove', origin: 'viewport', x: x + 40, y: y + 30, duration: 250 },
    { type: 'pointerUp', button: 0 },
  ] }] });
  assert.deepEqual(await size(), [1240, 840]);
  await f.openDiscord(true);
  assert.deepEqual(await size(), [1240, 840]);
  await writeFile(join(results, 'fenetre-rechargee.png'), Buffer.from(await f.call('/screenshot'), 'base64'));
});

test('Sauvegarde automatique : premier export, suite sans doublon, serveur supprimé', { timeout: 58_000 }, async (t) => {
  const world = movingWorld();
  const f = await setup(t, { world });
  const openTab = async () => {
    const tab = await f.newTab();
    await f.openDiscord();
    return tab;
  };
  const inPopup = async (tab, fn) => {
    await f.switchTo(f.control);
    const value = await fn();
    await f.switchTo(tab);
    return value;
  };
  const schedule = () => f.reply(async () => (await chrome.storage.local.get('vespry.scheduled'))['vespry.scheduled']);
  const zips = async () => (await f.reply(async () => chrome.downloads.search({})))
    .filter((d) => d.state === 'complete').sort((a, b) => a.id - b.id);
  const messagesOf = async (item) => {
    const files = await inspectZip({ item, filename: basename(item.filename), bytes: await readFile(item.filename) });
    return JSON.parse(formattedFiles(files, ['json'], 1)('json')[0]).messages.map((m) => m.content);
  };
  const twoDaysLater = () => f.reply(async () => {
    const { 'vespry.scheduled': s } = await chrome.storage.local.get('vespry.scheduled');
    const back = 2 * 86_400_000;
    await chrome.storage.local.set({ 'vespry.scheduled': {
      ...s, startedAt: s.startedAt - back, lastFiredAt: s.lastFiredAt - back, lastAttemptAt: undefined,
    } });
    // Changer la date fait reposer l'alarme par Vespry : la laisser faire avant de l'avancer.
    await new Promise((resolve) => setTimeout(resolve, 400));
    await chrome.alarms.create('vespry-scheduled-export', { when: Date.now() + 200 });
  });

  const tab = await openTab();
  // Le salon se coche d'abord : « Refaire automatiquement » apparaît avec une sélection.
  await f.begin('json', () => f.press('[role=radio]', 'Daily'));
  const [first] = await inPopup(tab, () => eventually(async () => { const z = await zips(); return z.length === 1 && z; }, 'premier .zip enregistré seul'));
  assert.equal((await messagesOf(first)).length, 4);

  world.post(channel.id, 'nouveau');
  const second = await inPopup(tab, async () => {
    await twoDaysLater();
    return (await eventually(async () => { const z = await zips(); return z.length === 2 && z; }, 'deuxième .zip'))[1];
  });
  assert.deepEqual(await messagesOf(second), ['nouveau']);

  world.gone = true;
  await inPopup(tab, async () => {
    await twoDaysLater();
    await eventually(async () => (await schedule()).problem === 'gone', 'serveur disparu noté');
  });
  await f.press('button', 'Automatic backup');
  await f.element('[role=status] strong', `Backup stopped · ${guild.name.trim()}`);
  await writeFile(join(results, 'sauvegarde-arretee.png'), Buffer.from(await f.call('/screenshot'), 'base64'));
});
