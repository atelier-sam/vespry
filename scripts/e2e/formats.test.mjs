import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import test from 'node:test';
import { openGroup, channel, dm, formats, group, openFixture, prepare, start, thread } from './browser.mjs';
import { formattedFiles, inspectMessages, inspectRenderedHtml, inspectZip, readCsvRow } from './archive.mjs';

for (const [target, wanted] of [
  [channel, ['html']],
  [dm, ['json']],
  [group, ['csv']],
  [channel, ['txt']],
  [thread, ['html', 'json', 'csv', 'txt']],
]) {
  test(`Export ${target.name ?? 'MP'} en ${wanted.join('+')}`, { timeout: 36_000 }, async (t) => {
    const withThread = target === thread;
    const f = await openFixture(t, { extraChannels: withThread ? [thread] : [] });
    const page = await f.open();
    await prepare(page, { target: withThread ? channel : target, wanted, includeThreads: withThread });
    const saved = await f.download(await start(page));
    const files = await inspectZip(saved);
    const get = formattedFiles(files, wanted, withThread ? 2 : 1);
    if (target === channel) assert.match(saved.filename, /Étude 🐾 _ v1\.2\.zip$/);
    if (wanted.includes('html')) {
      for (const html of get('html')) assert.match(html, /^<!doctype html>/);
      await inspectRenderedHtml(f, files);
    }
    if (wanted.includes('json')) {
      for (const json of get('json')) {
        const id = JSON.parse(json).channel.id;
        assert.ok(withThread ? [channel.id, thread.id].includes(id) : id === target.id);
        inspectMessages(json, id, 4);
      }
      if (withThread) assert.equal(new Set(get('json').map((json) => JSON.parse(json).channel.id)).size, 2);
    }
    if (wanted.includes('csv')) {
      for (const csv of get('csv')) {
        const [header, ...rows] = csv.trimEnd().split(/\r?\n/).map(readCsvRow);
        assert.equal(rows.length, 4);
        for (const row of rows) assert.equal(row.length, header.length);
        assert.ok(rows[0].some((cell) => cell.startsWith('Message 1 — café, "citation"')));
      }
    }
    if (wanted.includes('txt')) {
      for (const txt of get('txt')) assert.match(txt, /Message 1 — café, "citation"/);
    }
  });
}

test('archive chiffrée enregistrée, ouverte avec son mot de passe', { timeout: 36_000 }, async (t) => {
  const f = await openFixture(t);
  const page = await f.open();
  const password = 'Fixture-Archive-94';
  await prepare(page, { wanted: ['json'] });
  await openGroup(page, 'file');
  await page.getByPlaceholder('Type a password').fill(password);
  const saved = await f.download(await start(page));
  const files = await inspectZip(saved, password);
  const [json] = formattedFiles(files, ['json'], 1)('json');
  inspectMessages(json, channel.id, 4);
});

// Dossier facultatif où garder captures et fichiers, pour les regarder.
const shots = process.env.VESPRY_SHOTS;
const keep = async (name, bytes) => {
  if (!shots) return;
  await mkdir(shots, { recursive: true });
  await writeFile(`${shots}/${name}`, bytes);
};

test('Excel et collection du serveur', { timeout: 36_000 }, async (t) => {
  const f = await openFixture(t);
  const page = await f.open();
  await prepare(page, { wanted: ['xlsx', 'html'] });
  await page.locator('.v-mchip').getByText('Server emojis & stickers', { exact: true }).or(
    page.locator('.v-mchip', { hasText: 'Server emojis & stickers' })).first().click();
  if (shots) await keep('reglages.png', await page.screenshot());
  const files = await inspectZip(await f.download(await start(page)));
  const names = [...files.keys()];
  assert.equal(names.filter((n) => /^excel\/.+\.xlsx$/.test(n)).length, 1);
  assert.ok(names.includes('server/emojis/chouette_1200000000000000001.png'), names.join(', '));
  assert.ok(names.includes('server/stickers/hibou_1200000000000000002.png'), names.join(', '));
  await keep('salon.xlsx', files.get(names.find((n) => n.endsWith('.xlsx'))));
  const html = Buffer.from(files.get(names.find((n) => n.startsWith('html/')))).toString('utf8');
  const view = await f.ctx.newPage();
  await view.setContent(html);
  await view.evaluate(() => { window.print = () => { window.printed = true; }; });
  await view.getByRole('button', { name: 'Print or save as PDF' }).click();
  await view.waitForFunction(() => window.printed === true);
  if (shots) {
    await keep('page.png', await view.screenshot());
    await keep('page.pdf', await view.pdf({ printBackground: true }));
  }
});

test('Médias seuls : les fichiers joints et rien à lire', { timeout: 36_000 }, async (t) => {
  const f = await openFixture(t);
  const page = await f.open();
  await prepare(page, { wanted: ['media'] });
  const names = [...(await inspectZip(await f.download(await start(page)))).keys()];
  assert.ok(names.some((n) => /^media\/.+preuve\.png$/.test(n)), names.join(', '));
  assert.deepEqual(names.filter((n) => /^(html|json|csv|txt|excel|avatars|emojis|server)\//.test(n)), []);
});
