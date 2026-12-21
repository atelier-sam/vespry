import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { configure, Uint8ArrayReader, Uint8ArrayWriter, ZipReader } from '@zip.js/zip.js';
import { content } from './fixture.mjs';

configure({ useWebWorkers: false });

async function readZip(bytes, password) {
  assert.equal(Buffer.from(bytes.subarray(0, 4)).toString('hex'), '504b0304');
  const zip = new ZipReader(new Uint8ArrayReader(bytes));
  try {
    const files = new Map();
    for (const entry of await zip.getEntries()) {
      if (entry.directory) continue;
      assert.ok(!files.has(entry.filename), `entrée ZIP dupliquée : ${entry.filename}`);
      files.set(entry.filename, await entry.getData(new Uint8ArrayWriter(), { password, checkSignature: true }));
    }
    return files;
  } finally {
    await zip.close();
  }
}

export async function inspectZip(saved, password) {
  assert.match(saved.filename, /\.zip$/i);
  assert.equal(saved.item.mime, 'application/zip');
  if (password === undefined) return readZip(saved.bytes);
  await assert.rejects(readZip(saved.bytes), /encrypted entry|password/i);
  const wrapped = await readZip(saved.bytes, password);
  assert.deepEqual([...wrapped.keys()], ['export.zip']);
  return readZip(wrapped.get('export.zip'));
}

export function formattedFiles(files, wanted, channelCount) {
  const found = [...files.keys()].filter((name) => /^(html|json|csv|txt)\//.test(name));
  for (const name of found) {
    const ext = name.split('/')[0];
    assert.ok(wanted.includes(ext), `format inattendu : ${name}`);
    assert.ok(name.endsWith(`.${ext}`), `extension incorrecte : ${name}`);
  }
  for (const format of wanted) {
    assert.equal(found.filter((name) => name.startsWith(`${format}/`)).length, channelCount);
  }
  return (format) => found.filter((name) => name.startsWith(`${format}/`))
    .map((name) => Buffer.from(files.get(name)).toString('utf8'));
}

export function inspectMessages(json, id, count) {
  const parsed = JSON.parse(json);
  assert.equal(parsed.channel.id, id);
  assert.equal(parsed.messageCount, count);
  assert.deepEqual(parsed.messages.map((m) => m.content), Array.from({ length: count }, (_, i) => content(i + 1)));
  assert.equal(new Set(parsed.messages.map((m) => m.id)).size, count);
  if (count > 0) assert.match(parsed.messages.at(-1).attachments[0].localPath, /preuve\.png$/);
}

export async function extractHtml(dir, files) {
  for (const [filename, bytes] of files) {
    const path = resolve(dir, filename);
    assert.ok(!relative(dir, path).startsWith('..'));
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes);
  }
  const html = [...files.keys()].find((name) => name.startsWith('html/'));
  return pathToFileURL(join(dir, html)).href;
}

export async function inspectRenderedHtml(fixture, files) {
  const url = await extractHtml(join(fixture.dir, 'extracted'), files);
  const page = await fixture.ctx.newPage();
  try {
    await page.goto(url);
    await page.getByText(/^Message 1 — café/).first().waitFor();
    const images = await page.locator('img[src]').all();
    assert.ok(images.length >= 2, 'images locales dans le HTML');
    for (const image of images) {
      const url = await image.getAttribute('src');
      if (!url.startsWith('../')) continue;
      await image.scrollIntoViewIfNeeded();
      await image.evaluate((img) => img.decode());
    }
    const attachment = page.locator('img[src$="preuve.png"]');
    assert.equal(await attachment.evaluate((img) => img.naturalWidth), 1);
  } finally {
    await page.close();
  }
}

// Les cellules CSV peuvent contenir des virgules ou des guillemets doublés.
export function readCsvRow(line) {
  return [...line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)]
    .map(([, cell]) => cell.startsWith('"') ? cell.slice(1, -1).replaceAll('""', '"') : cell);
}
