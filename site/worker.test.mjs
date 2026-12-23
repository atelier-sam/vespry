import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker, { parseRange } from './worker.mjs';

const file = new Uint8Array(1000).map((_, i) => i % 251);
const env = { ASSETS: { fetch: async (r) => { assert.equal(r.headers.get('range'), null); return new Response(file, { status: 200, headers: { 'content-type': 'video/mp4', 'content-length': '1000' } }); } } };
const get = (range, path = '/video/a.mp4') => worker.fetch(new Request(`https://x${path}`, { headers: range ? { range } : {} }), env);

test('morceau demandé par Safari (bytes=0-1)', async () => {
  const r = await get('bytes=0-1');
  assert.equal(r.status, 206);
  assert.equal(r.headers.get('content-range'), 'bytes 0-1/1000');
  assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [0, 1]);
});
test('fin ouverte, fin du fichier, hors du fichier', () => {
  assert.deepEqual(parseRange('bytes=990-', 1000), { start: 990, end: 999 });
  assert.deepEqual(parseRange('bytes=-10', 1000), { start: 990, end: 999 });
  assert.deepEqual(parseRange('bytes=0-99999', 1000), { start: 0, end: 999 });
  assert.equal(parseRange('bytes=1000-', 1000), 'invalid');
  assert.equal(parseRange('lignes=1-2', 1000), null);
});
test('sans Range : le fichier entier', async () => {
  const r = await get(null);
  assert.equal(r.status, 200);
  assert.equal((await r.arrayBuffer()).byteLength, 1000);
});
test('hors du fichier : 416', async () => { assert.equal((await get('bytes=5000-')).status, 416); });
