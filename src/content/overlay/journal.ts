/** Journal visible d'une tâche (export, suppression, ménage) : horodaté et traduit. */
import { t } from '../../ui/i18n';
import { formatClock } from '../../ui/locale-format';
import type { StopKind } from '../../engine/types';

const MAX_LOG = 250;

/** Heure du journal, dans le format de la langue de l'interface (24 h). */
function clock(): string {
  return formatClock(new Date());
}

type LogParams = Record<string, string | number>;

/**
 * UNIQUE porte d'entrée du journal d'export visible : horodate et traduit.
 * Toute ligne passe par une clé `log.*` (ou une clé existante réutilisée) ;
 * `log-i18n.test.ts` refuse qu'un texte en dur ou un `clock()` hors d'ici
 * réapparaisse (le journal était écrit en français pour les 15 langues).
 *
 * Le journal est aussi recopié dans le rapport de bug (`diagnostics.ts`), qui
 * masque les noms de salon : `#{channel}` doit rester suivi de « … », « · »,
 * « — » ou de la fin de ligne dans chaque langue (testé).
 */
export function journal(key: string, params?: LogParams): string {
  return `${clock()}  ${t(key, params)}`;
}

/** Raison d'un arrêt net, dans la langue de l'interface (clés `stop.*`). */
export function stopText(kind: StopKind): string {
  return t(`stop.${kind}`);
}

/** Ajoute une ligne à un log plafonné (mute la dernière ligne si dépassement). */
export function pushLog(log: string[], line: string): void {
  log.push(line);
  if (log.length > MAX_LOG) log.splice(0, log.length - MAX_LOG);
}
