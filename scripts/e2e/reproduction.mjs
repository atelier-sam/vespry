import assert from 'node:assert/strict';
import test from 'node:test';
import { openFixture, prepare, start } from './browser.mjs';

for (const listener of [undefined, 'observe', 'force-txt']) {
  test(`Téléchargement HTML — ${listener ?? 'Vespry seule'}`, { timeout: 65_000 }, async (t) => {
    const f = await openFixture(t, { listener });
    const page = await f.open();
    await prepare(page);
    const task = await start(page);
    const { filename, item, bytes } = await f.download(task);
    const worker = f.ctx.serviceWorkers().find((w) => w.url().endsWith('/listener.js'));
    const seen = worker && await worker.evaluate(async () => (await chrome.storage.local.get('seen')).seen);
    console.log(JSON.stringify({ listener, filename, mime: item.mime, seen, cdn: f.cdn.length, api: f.api }));
    assert.equal(bytes.subarray(0, 2).toString(), 'PK');
    const baseline = process.env.VESPRY_E2E_BASELINE === '1';
    assert.equal(item.mime, baseline ? 'text/plain' : 'application/zip');
    if (listener) assert.equal(seen?.mime, item.mime, 'la vraie extension témoin a reçu l’événement');
    const suffix = baseline ? '.txt' : '.zip';
    assert.ok(filename.endsWith(suffix));
    // Le navigateur accepte le nom de base demandé par l'autre extension
    // et recalcule le suffixe en fonction du MIME.
    if (listener === 'force-txt') assert.equal(filename, `fixture${suffix}`);
  });
}
