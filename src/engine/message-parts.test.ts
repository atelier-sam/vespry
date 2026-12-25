import { describe, expect, it } from 'vitest';
import {
  ENGLISH_LABELS, csvHeader, csvMessage, htmlHeader, toCsv, toHtml, toTxt, txtHeader, txtMessage, type ExportContext,
} from './exporters';
import { collectAssets } from './media';
import type { RawMessage } from './types';

const ALL = { images: true, videos: true, audio: true, files: true };
const ctx: ExportContext = {
  guildName: 'Studio', guildId: 'g', channelName: 'croquis', channel: { id: 'c', name: 'croquis', type: 0 },
  urlToPath: new Map([['https://cdn/plan.png', 'media/croquis/plan.png']]),
  labels: ENGLISH_LABELS,
  channelFiles: new Map([['t1', 'croquis.retours.html']]),
};
const msg = (o: Partial<RawMessage> = {}): RawMessage => ({
  id: '1', type: 0, channel_id: 'c', author: { id: 'u', username: 'sora' }, content: '',
  timestamp: '2026-01-02T09:30:00.000Z', attachments: [], embeds: [], ...o,
});
const plan = { id: 'a', filename: 'plan.png', size: 2_400_000, url: 'https://cdn/plan.png', proxy_url: '', content_type: 'image/png' };

describe('message transféré (message_snapshots)', () => {
  const forwarded = msg({
    message_reference: { type: 1 },
    message_snapshots: [{ message: { content: 'le plan du **niveau**', attachments: [plan] } }],
  });

  it('garde le texte et le fichier dans les trois formats lisibles', () => {
    const html = toHtml(ctx, [forwarded]);
    expect(html).toContain('<strong>niveau</strong>');
    expect(html).toContain('src="../media/croquis/plan.png"');
    for (const out of [toTxt(ctx, [forwarded]), toCsv(ctx, [forwarded])]) {
      expect(out).toContain('niveau');
      expect(out).toContain('media/croquis/plan.png');
    }
  });

  it('télécharge ses médias', () => {
    expect(collectAssets(forwarded, ALL).map((d) => d.url)).toContain('https://cdn/plan.png');
  });
});

describe('composants V2', () => {
  const bot = msg({
    type: 20,
    components: [{
      type: 17,
      components: [
        { type: 10, content: 'Build **142** prêt' },
        { type: 12, items: [{ media: { url: 'https://cdn/gallery.png' } }] },
        { type: 1, components: [{ type: 2, label: 'Jouer' }] },
      ],
    }],
  });

  it('rend texte, galerie et boutons, et télécharge la galerie', () => {
    const html = toHtml(ctx, [bot]);
    expect(html).toContain('Build <strong>142</strong>');
    expect(html).toContain('src="https://cdn/gallery.png"');
    expect(html).toContain('Jouer');
    expect(toTxt(ctx, [bot])).toContain('Build');
    expect(toCsv(ctx, [bot])).toContain('https://cdn/gallery.png');
    expect(collectAssets(bot, ALL).map((d) => d.url)).toContain('https://cdn/gallery.png');
  });
});

describe('blocs repliables et menus d’actions', () => {
  const bot = msg({
    components: [
      {
        type: 24,
        items: [{
          label: 'Journal <1>', description: 'détail',
          components: [
            { type: 10, content: 'ligne cachée' },
            { type: 12, items: [{ media: { url: 'https://cdn/fold.png' } }] },
          ],
        }],
      },
      {
        type: 1,
        components: [{
          type: 25,
          groups: [{ label: 'Outils', components: [{
            type: 26, style: 3, label: 'Ouvrir', description: 'le dossier', url: 'https://ex.org/a',
          }] }],
        }],
      },
    ],
  });

  it('gardent leurs titres, leur contenu et leurs actions dans les exports', () => {
    const html = toHtml(ctx, [bot]);
    expect(html).toContain('<summary>Journal &lt;1&gt; · détail</summary>');
    expect(html).toContain('ligne cachée');
    expect(html).toContain('Outils');
    expect(html).toContain('href="https://ex.org/a"');
    const txt = toTxt(ctx, [bot]);
    for (const text of ['Journal <1>', 'détail', 'ligne cachée', 'Outils', 'Ouvrir']) expect(txt).toContain(text);
    for (const out of [txt, toCsv(ctx, [bot])]) {
      for (const text of ['ligne cachée', 'Ouvrir · le dossier → https://ex.org/a']) expect(out).toContain(text);
    }
    expect(collectAssets(bot, ALL).map((d) => d.url)).toContain('https://cdn/fold.png');
  });
});

describe('liens et repères des exports lisibles', () => {
  it('un fichier non téléchargé garde son adresse en TXT et CSV', () => {
    const m = msg({ attachments: [{ ...plan, filename: 'x.zip', url: 'https://cdn/x.zip' }] });
    expect(toTxt(ctx, [m])).toContain('https://cdn/x.zip');
    expect(toCsv(ctx, [m])).toContain('https://cdn/x.zip');
  });

  it('un sticker et une image d’embed sont listés', () => {
    const m = msg({
      sticker_items: [{ id: '9', name: 'hibou', format_type: 1 }],
      embeds: [{ title: 'Page', url: 'https://ex.org', image: { url: 'https://cdn/e.png' } }],
    });
    for (const out of [toTxt(ctx, [m]), toCsv(ctx, [m])]) {
      expect(out).toContain('stickers/9.png');
      expect(out).toContain('https://cdn/e.png');
    }
  });

  it('l’audio d’un aperçu a son lecteur en HTML et son adresse ailleurs', () => {
    const m = msg({ embeds: [{ audio: { url: 'https://cdn/a.mp3' } }] });
    expect(toHtml(ctx, [m])).toMatch(/<audio[^>]*src="https:\/\/cdn\/a\.mp3"/);
    for (const out of [toTxt(ctx, [m]), toCsv(ctx, [m])]) expect(out).toContain('https://cdn/a.mp3');
  });

  it('lie le fil à son fichier quand il fait partie de l’export', () => {
    const thread = { type: 11, name: 'Retours', message_count: 14 };
    expect(toHtml(ctx, [msg({ thread: { ...thread, id: 't1' } })])).toContain('href="croquis.retours.html"');
    expect(toHtml(ctx, [msg({ thread: { ...thread, id: 't2' } })])).toContain('<span class="thread"');
  });

  it('dessine la forme d’onde d’un vocal, et l’ignore si elle est illisible', () => {
    const voice = { ...plan, filename: 'voice-message.ogg', url: 'https://cdn/v.ogg', content_type: 'audio/ogg', duration_secs: 12.3 };
    expect(toHtml(ctx, [msg({ attachments: [{ ...voice, waveform: btoa('\x10\xff\x40') }] })])).toContain('0:12');
    expect(toHtml(ctx, [msg({ attachments: [{ ...voice, waveform: '***' }] })])).not.toContain('class="wave"');
  });

  it('le TXT en flux est identique au TXT en bloc, et nomme les personnes citées', () => {
    const list = [msg({ content: 'bonjour <@7>', mentions: [{ id: '7', username: 'nami' }] }), msg({ id: '2', content: 'b' })];
    const bulk = toTxt(ctx, list);
    expect(bulk).toContain('bonjour @nami');
    expect(txtHeader(ctx, 2) + list.map((m) => txtMessage(ctx, m)).join('')).toBe(`${bulk}\n`);
  });

  it('sépare les jours', () => {
    const out = toHtml(ctx, [msg({ content: 'a' }), msg({ content: 'b', timestamp: '2026-01-04T09:30:00.000Z' })]);
    expect(out.match(/class="day"/g)).toHaveLength(2);
    expect(out).toContain('January 4, 2026');
  });

  it('le CSV a les mêmes colonnes en flux et en bloc, la page annonce sa langue', () => {
    const m = msg({ content: 'x' });
    expect(toCsv(ctx, [m]).slice(1)).toBe(csvHeader() + csvMessage(ctx, m));
    expect(htmlHeader({ ...ctx, labels: { ...ENGLISH_LABELS, locale: 'fr' } }, 1)).toContain('<html lang="fr">');
  });
});
