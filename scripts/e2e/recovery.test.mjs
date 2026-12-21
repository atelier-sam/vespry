import assert from 'node:assert/strict';
import test from 'node:test';
import { channel, eventually, guild, openFixture, prepare, start } from './browser.mjs';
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

test('sauvegarde planifiée, retrouvée après réouverture et exécutée par Chromium', { timeout: 48_000 }, async (t) => {
  const fixture = await openFixture(t);
  const page = await fixture.open();
  await page.getByRole('button', { name: 'Automatic backup' }).click();
  await page.getByRole('radio', { name: 'Daily' }).click();
  const server = page.locator('select').filter({ has: page.getByRole('option', { name: 'Choose a server…' }) });
  await server.selectOption(guild.id);
  await page.getByRole('button', { name: 'Turn on the backup' }).click();
  await page.getByRole('status').getByText(/Backup on/).waitFor();
  await page.close();
  const reopened = await fixture.open();
  await reopened.getByRole('button', { name: 'Automatic backup' }).click();
  await reopened.getByRole('status').getByText(/Backup on/).waitFor();
  const alarmName = 'vespry-scheduled-export';
  const alarm = await eventually(() => fixture.sw.evaluate((name) => chrome.alarms.get(name), alarmName), 'alarme enregistrée');
  assert.ok(alarm.scheduledTime > Date.now());
  // Avance uniquement l'échéance du vrai réveil Chrome, sans appeler le
  // gestionnaire ni écrire dans la configuration enregistrée par l'interface.
  await fixture.sw.evaluate((name) => chrome.alarms.create(name, { when: Date.now() + 200 }), alarmName);
  const saved = await fixture.download(reopened.locator('.v-task').first());
  const files = await inspectZip(saved);
  assert.match(formattedFiles(files, ['html'], 1)('html')[0], /Message 1/);
  const last = await eventually(async () => {
    const result = await fixture.sw.evaluate(() => chrome.storage.local.get('vespry.scheduled'));
    return result['vespry.scheduled']?.lastFiredAt;
  }, 'trace du déclenchement dans la planification');
  assert.ok(Number.isFinite(last));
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
