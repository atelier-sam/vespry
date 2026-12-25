import { describe, expect, it } from 'vitest';
import { BlobReader, TextWriter, ZipReader } from '@zip.js/zip.js';
import { ENGLISH_LABELS, type ExportContext } from './exporters';
import { cellText, toXlsx } from './xlsx';
import type { RawMessage } from './types';

const ctx: ExportContext = {
  guildName: 'Studio', guildId: '1', channelName: 'croquis',
  channel: { id: 'c1', name: 'croquis', type: 0 }, urlToPath: new Map(), labels: ENGLISH_LABELS,
};
const msg = (id: string, content: string): RawMessage => ({
  id, type: 0, channel_id: 'c1', author: { id: 'u1', username: 'sam' }, content,
  timestamp: '2026-01-01T12:00:00.000Z', attachments: [], embeds: [],
});

async function parts(blob: Blob): Promise<Record<string, string>> {
  const reader = new ZipReader(new BlobReader(blob));
  const out: Record<string, string> = {};
  for (const entry of await reader.getEntries()) {
    if (!entry.directory) out[entry.filename] = await entry.getData(new TextWriter());
  }
  await reader.close();
  return out;
}

describe('cellText', () => {
  it('neutralise ce qui casserait le classeur', () => {
    expect(cellText('a\u0001b <c> & \uD800 _x0041_')).toBe('ab &lt;c&gt; &amp; \uFFFD _x005F_x0041_');
    expect(cellText('😀')).toBe('😀');
  });
  it('coupe à la taille d’une cellule sans casser un emoji', () => {
    const cut = cellText(`${'a'.repeat(32_765)}😀😀`);
    expect(cut).toHaveLength(32_766);
    expect(cut.endsWith('a…')).toBe(true);
  });
});

describe('toXlsx', () => {
  it('écrit en-tête, vraie date et formule gardée en texte', async () => {
    const files = await parts(await toXlsx(ctx, [msg('1', '=2+2')]));
    expect(Object.keys(files)).toContain('xl/workbook.xml');
    const sheet = files['xl/worksheets/sheet1.xml'] as string;
    expect(sheet).toContain('<t xml:space="preserve">=2+2</t>');
    expect(sheet).not.toContain('<f>');
    expect(sheet).toContain('<c r="F2" s="2"><v>46023.5</v></c>');
    expect(sheet).toContain('<autoFilter ref="A1:J2"/>');
  });
  it('ouvre une feuille de plus au-delà de la limite', async () => {
    const files = await parts(await toXlsx(ctx, [msg('1', 'un'), msg('2', 'deux'), msg('3', 'trois')], 2));
    expect(files['xl/worksheets/sheet2.xml']).toContain('trois');
    expect(files['xl/workbook.xml']).toContain('name="Messages 2"');
  });
});
