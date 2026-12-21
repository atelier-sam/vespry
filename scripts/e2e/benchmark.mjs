import assert from 'node:assert/strict';
import test from 'node:test';
import { openFixture, prepare, start } from './browser.mjs';

test('1000 messages et trois auteurs', { timeout: 170_000 }, async (t) => {
  const f = await openFixture(t, { size: 1000, cdnDelay: 10 });
  const page = await f.open();
  await prepare(page, { wanted: ['json'], includeThreads: true });
  const baseline = process.env.VESPRY_E2E_BASELINE === '1';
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
  assert.equal(saved.bytes.subarray(0, 2).toString(), 'PK');
  assert.equal(metrics.api, baseline ? 14 : 12);
  assert.equal(metrics.cdn, baseline ? 2001 : 5);
  assert.ok(metrics.peakCdn > 0 && metrics.peakCdn <= 6);
});
