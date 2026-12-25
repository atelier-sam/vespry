import { describe, expect, it } from 'vitest';
import { requestError, zeroCounts, type CleanupView } from '../../engine/cleanup-types';
import { t } from '../../ui/i18n';
import { confirmableView, filterLines, readFilters, skippedOf, type DateField } from './cleanup-form';

const date = (value = '', badInput = false): DateField => ({ value, validity: { badInput } });
const form = { after: date(), before: date(), keyword: '', hasAttachment: false, hasLink: false, keepPinned: true };

describe('filtres lus dans le formulaire', () => {
  it('date à moitié tapée : la recherche est refusée, jamais lancée sans borne', () => {
    expect(readFilters({ ...form, after: date('', true) })).toBe('bad-date');
    expect(readFilters({ ...form, before: date('', true) })).toBe('bad-date');
    expect(readFilters({ ...form, after: null })).toBe('bad-date');
  });

  it('champs vides : aucun filtre, épinglés gardés', () => {
    expect(readFilters(form)).toEqual({ keepPinned: true });
  });

  it('les deux jours sont compris en entier', () => {
    expect(readFilters({ ...form, after: date('2026-01-05'), before: date('2026-01-05') })).toEqual({
      keepPinned: true,
      afterMs: new Date(2026, 0, 5).getTime(),
      beforeMs: new Date(2026, 0, 6).getTime() - 1,
    });
  });

  it('mot-clé fait d\'espaces : transmis, et refusé par le moteur au lieu d\'être oublié', () => {
    const filters = readFilters({ ...form, keyword: '   ' });
    expect(filters).toMatchObject({ keyword: '   ' });
    if (filters === 'bad-date') throw new Error('inattendu');
    expect(requestError({ action: 'delete', scope: { kind: 'dm', channels: [{ id: '1', name: 'a', type: 1 }] }, filters })).toBe('keyword');
  });
});

describe('filtres rappelés avant de confirmer', () => {
  it('chaque filtre du plan a sa ligne', () => {
    const text = filterLines({ filters: {
      afterMs: new Date(2026, 0, 5).getTime(), beforeMs: new Date(2026, 1, 6).getTime(),
      keyword: 'chat', hasAttachment: true, hasLink: true, keepPinned: true,
    } });
    expect(text).toHaveLength(5);
    expect(text[0]).toMatch(/5.*→.*6/);
    expect(text[1]).toContain('chat');
    expect(text.slice(2)).toEqual([t('clean.has_attachment'), t('clean.has_link'), t('clean.keep_pinned')]);
  });

  it('aucun filtre, épinglés compris : c\'est dit aussi', () => {
    expect(filterLines({ filters: { keepPinned: false } })).toEqual([t('clean.no_filter'), t('clean.pinned_too')]);
    expect(filterLines({ filters: {}, picked: 3 })).toEqual([t('clean.picked', { n: 3 }), t('clean.keep_pinned')]);
  });

  it('écartés : toutes les raisons additionnées', () => {
    const counts = zeroCounts();
    counts.skipped.pinned = 2;
    counts.skipped['not-mine'] = 3;
    expect(skippedOf(counts)).toBe(5);
  });
});

describe('la confirmation ne vaut que pour le ménage affiché à son ouverture', () => {
  const job = (id: string, status: CleanupView['status'] = 'planned'): CleanupView => ({ id, status } as CleanupView);

  it('toujours le dernier et toujours prêt : on peut confirmer', () => {
    expect(confirmableView('a', [job('z', 'completed'), job('a')])?.id).toBe('a');
  });

  it('un autre ménage est arrivé, il a démarré, il est effacé : plus rien à confirmer', () => {
    expect(confirmableView('a', [job('a'), job('b')])).toBeNull();
    expect(confirmableView('a', [job('a', 'running')])).toBeNull();
    expect(confirmableView('a', [job('b')])).toBeNull();
    expect(confirmableView('a', [])).toBeNull();
    expect(confirmableView(null, [job('a')])).toBeNull();
  });
});
