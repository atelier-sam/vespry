import assert from 'node:assert/strict';
import test from 'node:test';
import { formattedFiles, inspectMessages, inspectZip } from './archive.mjs';
import { channel, openFixture, prepare, start } from './browser.mjs';

const baseline = process.env.VESPRY_E2E_BASELINE === '1';

test('1000 messages et trois auteurs', { timeout: 170_000 }, async (t) => {
  const f = await openFixture(t, { size: 1000, cdnDelay: 10 });
  const page = await f.open();
  await prepare(page, { wanted: ['json'], includeThreads: true });
  const baseRequests = f.api.length;
  const started = performance.now();
  const task = await start(page);
  const queueMs = Math.round(performance.now() - started);
  let saved;
  try {
    saved = await f.download(task, baseline ? 150_000 : 25_000);
  } catch (error) {
    console.error(JSON.stringify({ queueMs, api: f.api, cdn: f.cdn.length, task: await task.innerText() }));
    throw error;
  }
  const metrics = {
    queueMs, totalMs: Math.round(performance.now() - started),
    api: f.api.length - baseRequests, cdn: f.cdn.length, peakCdn: f.peakCdn,
  };
  console.log(JSON.stringify(metrics));
  await checkArchive(saved);
  assert.equal(metrics.api, baseline ? 14 : 12);
  assert.equal(metrics.cdn, baseline ? 2001 : 5);
  assert.ok(metrics.peakCdn > 0 && metrics.peakCdn <= 6);
});

async function checkArchive(saved) {
  const files = await inspectZip(saved);
  const [json] = formattedFiles(files, ['json'], 1)('json');
  inspectMessages(json, channel.id, 1000);
  assert.deepEqual(JSON.parse(json).messages.map((m) => m.id),
    Array.from({ length: 1000 }, (_, i) => String(310000000000000001n + BigInt(i))));
}

test('le benchmark refuse une archive tronquée après PK', async () => {
  await assert.rejects(checkArchive({
    bytes: Buffer.from('PK'), filename: 'test.zip', item: { mime: 'application/zip' },
  }));
});

test('plafond de six transferts sur dix-sept médias distincts', { timeout: 35_000, skip: baseline }, async (t) => {
  const f = await openFixture(t, { size: 3, extraMedia: 12, cdnDelay: 300 });
  const page = await f.open();
  await prepare(page, { wanted: ['json'] });
  const files = await inspectZip(await f.download(await start(page)));
  assert.equal(new Set(f.cdn).size, 17);
  assert.equal(f.peakCdn, 6);
  const [json] = formattedFiles(files, ['json'], 1)('json');
  const paths = JSON.parse(json).messages.at(-1).embeds.map((e) => e.image.localPath);
  assert.equal(new Set(paths).size, 12);
  for (const path of paths) assert.ok(files.has(path));
});
