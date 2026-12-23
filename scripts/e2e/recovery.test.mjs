import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { channel, eventually, guild, movingWorld, openFixture, prepare, start } from './browser.mjs';
import { formattedFiles, inspectMessages, inspectZip } from './archive.mjs';

const messagesPath = `/channels/${channel.id}/messages?`;

test('crash du renderer Discord après la première page et reprise au curseur', { timeout: 38_000 }, async (t) => {
  const fixture = await openFixture(t, { size: 130, cdnDelay: 1000 });
  const page = await fixture.open();
  await prepare(page, { wanted: ['json'] });
  await start(page);
  await eventually(() => fixture.cdn.length === 5, 'premier lot en cours de persistance');
  const cdp = await fixture.ctx.newCDPSession(page);
  const crashed = page.waitForEvent('crash');
  void cdp.send('Page.crash').catch(() => {});
  await crashed;
  await page.close();
  // L'onglet est absent au moment de la page suivante ; la pause doit être
  // persistée avant le retour de Discord pour exercer la reprise automatique.
  const popup = await fixture.ctx.newPage();
  const origin = `chrome-extension://${new URL(fixture.sw.url()).host}`;
  await popup.goto(`${origin}/src/popup/popup.html`);
  await eventually(async () => {
    const reply = await popup.evaluate(() => chrome.runtime.sendMessage({
      kind: 'vespry-command', command: { cmd: 'list-runs' },
    }));
    return reply?.runs?.some((run) => run.status === 'paused' && run.messageCount === 100);
  }, 'pause avec 100 messages en checkpoint');
  await popup.close();
  const reopened = await fixture.open();
  const saved = await fixture.download(reopened.locator('.v-task').first());
  const files = await inspectZip(saved);
  inspectMessages(formattedFiles(files, ['json'], 1)('json')[0], channel.id, 130);
  assert.equal(fixture.cdn.length, 5);
  assert.equal(fixture.api.filter((request) => request.startsWith(messagesPath)).length, 2);
});

for (const [status, response, visible, downloads] of [
  [403, { code: 50001, message: 'Missing Access' }, 'PARTIAL', true],
  [429, { retry_after: 300, message: 'Too many requests' }, /Discord is asking to slow down/, false],
  [401, { message: 'Unauthorized' }, /Discord session expired/, false],
]) {
  test(`État affiché après HTTP ${status}`, { timeout: 27_000 }, async (t) => {
    const fixture = await openFixture(t, { beforeMessages: () => ({ status, json: response }) });
    const page = await fixture.open();
    await prepare(page);
    const task = await start(page);
    if (downloads) {
      await task.getByText(visible, { exact: true }).waitFor();
      await inspectZip(await fixture.download(task));
    } else {
      await task.getByText('PAUSED', { exact: true }).waitFor();
      await page.getByRole('alert').getByText(visible).waitFor();
      assert.equal(await task.getByRole('button', { name: 'Download .zip' }).count(), 0);
    }
    assert.equal(fixture.api.filter((request) => request.startsWith(messagesPath)).length, 1);
  });
}

test('sauvegarde automatique : premier export, suite sans doublon, salon puis serveur supprimés', { timeout: 58_000 }, async (t) => {
  const kept = channel;
  const other = { id: '1100000000000000011', type: 0, name: 'atelier', guild_id: guild.id };
  const ignored = { id: '1100000000000000012', type: 0, name: 'hors-sujet', guild_id: guild.id };
  const world = movingWorld();
  world.channels = [kept, other, ignored];
  const fixture = await openFixture(t, { world });
  const read = (key) => fixture.sw.evaluate(async (k) => (await chrome.storage.local.get(k))[k], key);
  const schedule = () => read('vespry.scheduled');
  const zips = async () => (await fixture.sw.evaluate(() => chrome.downloads.search({})))
    .filter((d) => d.state === 'complete').sort((a, b) => a.id - b.id);
  const messagesOf = async (item) => {
    const files = await inspectZip({ item, filename: basename(item.filename), bytes: await readFile(item.filename) });
    return Object.fromEntries([...files].filter(([name]) => name.startsWith('json/')).map(([, bytes]) => {
      const data = JSON.parse(Buffer.from(bytes).toString('utf8'));
      return [data.channel.id, data.messages.map((m) => m.content)];
    }));
  };
  // Deux jours passent : l'échéance est dépassée et le vrai réveil de Chrome sonne.
  const alarmName = 'vespry-scheduled-export';
  const twoDaysLater = () => fixture.sw.evaluate(async (name) => {
    const { 'vespry.scheduled': s } = await chrome.storage.local.get('vespry.scheduled');
    const back = 2 * 86_400_000;
    await chrome.storage.local.set({ 'vespry.scheduled': {
      ...s, startedAt: s.startedAt - back, lastFiredAt: s.lastFiredAt - back, lastAttemptAt: undefined,
    } });
    // Changer la date fait reposer l'alarme par Vespry : la laisser faire avant de l'avancer.
    await new Promise((resolve) => setTimeout(resolve, 400));
    await chrome.alarms.create(name, { when: Date.now() + 200 });
  }, alarmName);

  const page = await fixture.open();
  await prepare(page, { wanted: ['json'] });
  await page.locator('.v-crow').filter({ hasText: other.name }).locator('.v-cbx').click();
  await page.getByRole('radio', { name: 'Daily' }).click();
  await page.getByRole('button', { name: 'Launch and schedule' }).click();
  // Le premier .zip s'enregistre sans clic, avec la date dans son nom.
  const [first] = await eventually(async () => { const z = await zips(); return z.length === 1 && z; }, 'premier .zip enregistré seul');
  assert.match(basename(first.filename), /-\d{4}-\d\d-\d\d\.zip$/);
  const start = await messagesOf(first);
  assert.deepEqual(Object.keys(start).sort(), [kept.id, other.id].sort());
  assert.equal(start[kept.id].length, 4);
  const saved = await schedule();
  assert.deepEqual(saved.channels.map((c) => c.id).sort(), [kept.id, other.id].sort());
  assert.deepEqual(saved.options.formats, ['json']);
  assert.equal(saved.options.includeThreads, false);
  assert.ok(await fixture.sw.evaluate((name) => chrome.alarms.get(name), alarmName), 'alarme posée');

  // « Changer » rouvre l'export réglé comme la sauvegarde.
  await page.getByRole('button', { name: 'Automatic backup' }).click();
  await page.getByRole('button', { name: 'Change', exact: true }).click();
  await page.getByText('2/3', { exact: true }).waitFor();
  assert.equal(await page.getByRole('radio', { name: 'Daily' }).getAttribute('aria-checked'), 'true');
  assert.match(await page.getByText('JSON', { exact: true }).and(page.locator('.v-mchip')).getAttribute('class'), /\bon\b/);

  // Passage suivant : seulement le nouveau message, seulement les salons choisis.
  world.post(kept.id, 'nouveau un');
  world.post(ignored.id, 'jamais choisi');
  await twoDaysLater();
  const second = (await eventually(async () => { const z = await zips(); return z.length === 2 && z; }, 'deuxième .zip'))[1];
  const next = await messagesOf(second);
  assert.deepEqual(next[kept.id], ['nouveau un']);
  assert.deepEqual(next[other.id] ?? [], []);
  assert.equal(next[ignored.id], undefined);

  // Un salon choisi disparaît : l'autre est sauvegardé quand même, et la page le dit.
  world.channels = [kept, ignored];
  world.post(kept.id, 'nouveau deux');
  await twoDaysLater();
  const third = (await eventually(async () => { const z = await zips(); return z.length === 3 && z; }, 'troisième .zip'))[2];
  assert.deepEqual(await messagesOf(third), { [kept.id]: ['nouveau deux'] });
  await page.getByRole('button', { name: 'Automatic backup' }).click();
  await page.getByRole('status').getByText(/no longer visible to you: #atelier/).waitFor();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await eventually(async () => (await schedule()).channels.length === 1, 'salon retiré');

  // Rien de neuf : aucun fichier vide.
  await twoDaysLater();
  await eventually(async () => (await schedule()).lastFiredAt > Date.now() - 60_000, 'passage sans nouveauté');
  await new Promise((resolve) => setTimeout(resolve, 2500));
  assert.equal((await zips()).length, 3);

  // Le serveur disparaît : la sauvegarde s'arrête et l'alarme aussi.
  world.gone = true;
  await twoDaysLater();
  await eventually(async () => (await schedule()).problem === 'gone', 'serveur disparu noté');
  await page.getByRole('status').getByText(/Backup stopped/).waitFor();
  assert.equal(await fixture.sw.evaluate(async (name) => await chrome.alarms.get(name) ?? null, alarmName), null);
  await page.getByRole('button', { name: 'Got it' }).click();
  await page.getByRole('button', { name: 'Choose my channels' }).waitFor();
});

test('CDN continu au-delà de 30 secondes et flux bloqué après le premier octet',
  { timeout: 60_000 }, async (t) => {
    async function* video() {
      for (let i = 0; i < 9; i++) {
        if (i) await new Promise((resolve) => setTimeout(resolve, 4000));
        yield Buffer.alloc(1024, i);
      }
    }
    const fixture = await openFixture(t, {
      size: 1, video: true,
      cdnResponse: (url) => {
        if (url.pathname.endsWith('video.mp4')) return { stream: video() };
        if (url.pathname.startsWith('/avatars/')) return { stream: (async function* () {
          yield Buffer.from('x');
          await new Promise((resolve) => setTimeout(resolve, 33_000));
          yield Buffer.from('y');
        })() };
      },
    });
    const page = await fixture.open();
    await prepare(page, { wanted: ['json'] });
    const files = await inspectZip(await fixture.download(await start(page), 48_000));
    const data = JSON.parse(formattedFiles(files, ['json'], 1)('json')[0]);
    const path = data.messages[0].attachments[0].localPath;
    assert.equal(files.get(path)?.length, 9 * 1024);
    assert.equal(files.get(path).at(-1), 8);
    assert.ok(fixture.cdn.some((name) => name.startsWith('/avatars/')));
    assert.ok(![...files.keys()].some((name) => name.startsWith('avatars/')));
  });
