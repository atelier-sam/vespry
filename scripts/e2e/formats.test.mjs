import assert from 'node:assert/strict';
import test from 'node:test';
import { openGroup, channel, dm, formats, group, openFixture, prepare, start, thread } from './browser.mjs';
import { formattedFiles, inspectMessages, inspectRenderedHtml, inspectZip, readCsvRow } from './archive.mjs';

for (const [target, wanted] of [
  [channel, ['html']],
  [dm, ['json']],
  [group, ['csv']],
  [channel, ['txt']],
  [thread, Object.keys(formats)],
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
