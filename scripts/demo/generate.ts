/**
 * Fabrique l'export d'exemple du site avec le VRAI moteur : la conversation est
 * rangée dans le checkpoint, `packageRun` produit le .zip, et on l'ouvre dans
 * site/public/demo/<langue>/. Le site montre donc exactement ce que Vespry écrit.
 *
 * Lancé par scripts/demo/build.mjs (un processus par langue).
 */
import 'fake-indexeddb/auto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { BlobReader, TextWriter, Uint8ArrayWriter, ZipReader } from '@zip.js/zip.js';

const [lang = 'en', root = '.'] = process.argv.slice(2);
const version = (JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as { version: string }).version;
// Le moteur lit la langue et la version là où l'extension les trouve.
Object.defineProperty(globalThis, 'navigator', { value: { language: lang, hardwareConcurrency: 8, userAgent: '' }, configurable: true });
Object.defineProperty(globalThis, 'chrome', { value: { runtime: { getManifest: () => ({ version }) } } });

const { CheckpointStore } = await import('../../src/engine/checkpoint-store');
const { packageRun } = await import('../../src/engine/packager');
const { collectAssets } = await import('../../src/engine/media');
const { ALL_MEDIA } = await import('../../src/engine/checkpoint-types');
const { demo, GUILD_ID, MEDIA } = await import('./conversation');

const d = demo(lang === 'fr');
const runId = `demo-${lang}`;
const store = new CheckpointStore(runId);
await store.init();
await store.putRun({
  id: runId, guildId: GUILD_ID, guildName: 'Studio Kitsune', status: 'completed',
  options: { includeThreads: true, media: ALL_MEDIA, zones: [], zoneMode: 'any', formats: ['json', 'html', 'csv', 'txt'] },
  createdAt: Date.parse('2026-05-21T08:00:00Z'), updatedAt: Date.parse('2026-05-21T08:00:00Z'),
});
const seen = new Set<string>();
for (const [ch, messages] of [[d.channel, d.messages], [d.thread, d.threadMessages]] as const) {
  await store.putChannel({ runId, channelId: ch.id, name: ch.name ?? '', category: ch === d.thread ? d.channel.name ?? null : null, type: ch.type, status: 'done', cursor: null, messageCount: messages.length });
  await store.appendMessages(messages.map((m) => ({ runId, channelId: ch.id, messageId: m.id, message: m })));
  for (const m of messages) {
    for (const a of collectAssets(m, ALL_MEDIA)) {
      if (seen.has(a.assetId)) continue;
      seen.add(a.assetId);
      const media = MEDIA[a.url];
      if (!media) throw new Error(`média sans dessin : ${a.url}`);
      const bytes = media.endsWith('.md') ? Buffer.from(d.notes) : await readFile(join(root, 'scripts/demo/media', media));
      await store.putAsset({ runId, channelId: ch.id, ...a, status: 'done', blob: new Blob([new Uint8Array(bytes)]) });
    }
  }
}
const { blob } = await packageRun(store, runId);
const out = join(root, 'site/public/demo', lang);
await mkdir(out, { recursive: true });
await writeFile(join(out, 'studio-kitsune.zip'), new Uint8Array(await blob.arrayBuffer()));
const zip = new ZipReader(new BlobReader(blob), { useWebWorkers: false });
const tree: { path: string; size: number }[] = [];
for (const entry of await zip.getEntries()) {
  if (entry.directory || !entry.getData) continue;
  const path = join(out, entry.filename);
  await mkdir(dirname(path), { recursive: true });
  const data = /\.(html|json|csv|txt|md)$/.test(entry.filename) ? await entry.getData(new TextWriter()) : await entry.getData(new Uint8ArrayWriter());
  await writeFile(path, data);
  tree.push({ path: entry.filename, size: entry.uncompressedSize });
}
await writeFile(join(out, 'tree.json'), `${JSON.stringify({ channel: d.channel.name, zipSize: blob.size, files: tree }, null, 1)}\n`);
// Table des adresses pour capture.mjs, qui sert ces dessins au vrai panneau.
await writeFile(join(root, 'scripts/demo/dist', `media-${lang}.json`), JSON.stringify(MEDIA));
console.log(lang, tree.length, 'fichiers,', blob.size, 'octets');
process.exit(0);
