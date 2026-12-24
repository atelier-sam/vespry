/**
 * Ménage : ce que l'écran lit du formulaire et ce qu'il en rappelle ensuite.
 * Fonctions pures, testées sans navigateur : une erreur ici efface trop.
 */
import type { CleanupCounts, CleanupFilters, CleanupView } from '../../engine/cleanup-types';
import { t } from '../../ui/i18n';
import { formatLocale } from '../../ui/locale-format';

/** Ce qu'on lit d'un champ de date (`HTMLInputElement`). */
export interface DateField {
  value: string;
  validity: { badInput: boolean };
}

const startOfDay = (day: string): number => new Date(`${day}T00:00:00`).getTime();
const endOfDay = (day: string): number => new Date(`${day}T23:59:59.999`).getTime();

/**
 * Filtres demandés, ou `bad-date`. Une date à moitié tapée vaut `''`, comme un
 * champ vide : sans `badInput`, la recherche partirait sans borne et viserait
 * tout l'historique. Le mot-clé part tel quel ; le moteur refuse les espaces seuls.
 */
export function readFilters(form: {
  after: DateField | null; before: DateField | null; keyword: string;
  hasAttachment: boolean; hasLink: boolean; keepPinned: boolean;
}): CleanupFilters | 'bad-date' {
  const { after, before, keyword, hasAttachment, hasLink, keepPinned } = form;
  if (!after || !before || after.validity.badInput || before.validity.badInput) return 'bad-date';
  return {
    keepPinned,
    ...(after.value && { afterMs: startOfDay(after.value) }),
    ...(before.value && { beforeMs: endOfDay(before.value) }),
    ...(keyword !== '' && { keyword }),
    ...(hasAttachment && { hasAttachment }),
    ...(hasLink && { hasLink }),
  };
}

const day = (ms: number | undefined): string =>
  (ms === undefined ? '…' : new Date(ms).toLocaleDateString(formatLocale(), { dateStyle: 'medium' }));

/** Les filtres d'un ménage, en clair. L'absence de filtre se dit aussi. */
export function filterLines({ filters, picked }: Pick<CleanupView, 'filters' | 'picked'>): string[] {
  const { afterMs, beforeMs, keyword, hasAttachment, hasLink, keepPinned } = filters;
  const lines = [
    ...(picked !== undefined ? [t('clean.picked', { n: picked })] : []),
    ...(afterMs !== undefined || beforeMs !== undefined ? [`${t('clean.period')} · ${day(afterMs)} → ${day(beforeMs)}`] : []),
    ...(keyword !== undefined ? [`${t('clean.keyword')} · ${keyword}`] : []),
    ...(hasAttachment ? [t('clean.has_attachment')] : []),
    ...(hasLink ? [t('clean.has_link')] : []),
  ];
  if (lines.length === 0) lines.push(t('clean.no_filter'));
  return [...lines, t(keepPinned === false ? 'clean.pinned_too' : 'clean.keep_pinned')];
}

export const skippedOf = (counts: CleanupCounts): number =>
  Object.values(counts.skipped).reduce((a, b) => a + b, 0);

/**
 * Le ménage que la fenêtre de confirmation peut encore lancer : celui affiché à
 * son ouverture, à condition qu'il soit toujours le dernier et toujours prêt.
 */
export function confirmableView(id: string | null, cleanups: readonly CleanupView[]): CleanupView | null {
  const last = cleanups[cleanups.length - 1];
  return id !== null && last?.id === id && last.status === 'planned' ? last : null;
}
