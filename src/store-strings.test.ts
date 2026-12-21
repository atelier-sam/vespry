/**
 * Nom et résumé affichés par les stores (`public/_locales/<langue>/messages.json`).
 *
 * Pourquoi une garde : un texte trop long n'échoue qu'au téléversement, store
 * par store (Edge refuse un nom de plus de 45 caractères, Chrome un résumé de
 * plus de 132), et une langue de l'interface absente ici montrerait une fiche
 * anglaise à ses visiteurs sans que rien ne le signale.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const STORE_DIR = join(__dirname, '..', 'public', '_locales');
const UI_DIR = join(__dirname, 'locales');
const NAME_MAX = 45;
const SUMMARY_MAX = 132;

type Messages = Record<string, { message: string }>;

const storeLocales = readdirSync(STORE_DIR).filter((d) => !d.startsWith('.'));
const uiLocales = readdirSync(UI_DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.replace('.json', ''));

describe('textes des stores', () => {
  it('couvre chaque langue de l’interface', () => {
    const covered = new Set(storeLocales.map((l) => l.split('_')[0]));
    expect(uiLocales.filter((l) => !covered.has(l))).toEqual([]);
  });

  it.each(storeLocales)('%s : nom et résumé présents, dans les limites', (locale) => {
    const messages = JSON.parse(
      readFileSync(join(STORE_DIR, locale, 'messages.json'), 'utf8'),
    ) as Messages;
    const name = messages['extName']?.message ?? '';
    const summary = messages['extDescription']?.message ?? '';
    expect(name).toMatch(/^Vespry ?: .*Discord/);
    expect(name.length).toBeLessThanOrEqual(NAME_MAX);
    expect(summary).toContain('Discord');
    expect(summary.length).toBeGreaterThan(40);
    expect(summary.length).toBeLessThanOrEqual(SUMMARY_MAX);
  });
});
