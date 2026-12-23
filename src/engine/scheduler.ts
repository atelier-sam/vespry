/**
 * Planificateur d'export récurrent — Phase 3.
 *
 * Permet à l'utilisateur de programmer un export incrémental d'un serveur
 * Discord à fréquence régulière (quotidienne ou hebdomadaire), à une heure
 * UTC donnée. Implémentation via `chrome.alarms` côté service worker.
 *
 * Pourquoi UTC ? L'utilisateur peut voyager / changer de fuseau. Stocker
 * l'heure en UTC évite que l'alarme se décale d'elle-même. La UI affiche
 * l'heure localisée (informatif), mais ce qui est persisté est UTC.
 *
 * État stocké dans `chrome.storage.local` clé `vespry.scheduled`. Un seul
 * planning actif à la fois (simplicité V1) — l'utilisateur choisit UN
 * serveur cible. La fréquence est `'daily'` ou `'weekly'`.
 *
 * Cycle de vie :
 * 1. UI overlay → `saveSchedule(s)` → écrit storage.
 * 2. Service worker observe `chrome.storage.onChanged` → `installAlarmFor(s)`.
 * 3. À l'heure dite, `chrome.alarms.onAlarm` déclenche un export incrémental.
 *
 * Module isolé : aucune dépendance au moteur d'export. Testable sans
 * navigateur ni IndexedDB (logique pure + accès chrome.* mockable).
 */

import type { ExportOptions } from './checkpoint-types';

/** Clé du storage pour le planning unique actif. */
export const SCHEDULE_STORAGE_KEY = 'vespry.scheduled';

/** Nom de l'alarme `chrome.alarms` enregistrée par le service worker. */
export const SCHEDULED_EXPORT_ALARM_NAME = 'vespry-scheduled-export';

/** Ce qu'une sauvegarde reprend de l'export d'origine. Jamais le mot de passe : Vespry ne le garde pas. */
export type BackupOptions = Pick<
  ExportOptions, 'media' | 'formats' | 'includeThreads' | 'includeReactionUsers' | 'partitionSize' | 'zones' | 'zoneMode'
>;

/** Fréquence supportée. */
export type ScheduleFrequency = 'daily' | 'weekly';

/**
 * Configuration d'un export récurrent. `guildName` est dénormalisé (cache
 * local) pour pouvoir afficher le nom dans la UI même quand l'offscreen
 * n'a pas encore rechargé la liste des serveurs.
 *
 * `hourUtc` : 0..23. Pour un planning hebdomadaire, l'export tombe sur le
 * MÊME jour de la semaine que le moment où l'utilisateur a sauvegardé
 * (`startedAt`), quel que soit le nombre de redémarrages du navigateur.
 */
export interface ScheduledExport {
  guildId: string;
  guildName: string;
  /** Salons choisis, avec leur nom d'alors (pour les nommer s'ils disparaissent). Absent = tous, nouveaux compris. */
  channels?: { id: string; name: string }[];
  /** Réglages repris de l'export. Absent sur les plannings d'avant : HTML, tous les médias, sans les fils. */
  options?: BackupOptions;
  /** Salons choisis que Discord ne montre plus, au dernier passage. */
  missing?: string[];
  frequency: ScheduleFrequency;
  /** Heure UTC, 0..23. */
  hourUtc: number;
  /**
   * Date (`Date.now()`-compatible) du dernier déclenchement effectif —
   * mis à jour par `service-worker.ts` / `firefox/background.ts` après
   * que `scheduled-export-fire` ait réussi à enqueuer un export. Sert
   * au popup pour afficher « Dernière exécution : il y a 3 h ».
   * Absent si jamais déclenché ; non requis (corruption-safe).
   */
  lastFiredAt?: number;
  /** Quand l'utilisateur a enregistré ce planning : l'origine du calendrier. Posé au premier réveil s'il manque. */
  startedAt?: number;
  /** Dernier essai, réussi ou non : un échec n'est pas retenté avant l'échéance suivante. */
  lastAttemptAt?: number;
  /** Ce qui a empêché la dernière sauvegarde. Absent si elle est partie. */
  problem?: ScheduleProblem;
}

/**
 * - `gone`       : serveur supprimé, quitté ou interdit. Plus aucun essai : seul l'utilisateur peut choisir la suite.
 * - `no-channels`: tous les salons choisis ont disparu. Même arrêt.
 * - `signed-out` : Discord n'est plus connecté.
 * - `refused`    : Discord a dit non (vérification, protection, débit). Ne jamais insister.
 * - `unfinished` : la sauvegarde précédente n'est pas terminée ; en ajouter une autre ferait des doublons.
 * - `error`      : le reste (réseau, moteur).
 */
export const SCHEDULE_PROBLEMS = ['gone', 'no-channels', 'signed-out', 'refused', 'unfinished', 'error'] as const;
export type ScheduleProblem = (typeof SCHEDULE_PROBLEMS)[number];

/** Problème sans retour : plus aucun essai, seul l'utilisateur peut choisir la suite. */
export const isStopped = (s: { problem?: unknown }): boolean => s.problem === 'gone' || s.problem === 'no-channels';

/** Champs qui ne touchent pas au calendrier : inutile de reposer l'alarme. */
const BOOKKEEPING = new Set(['lastFiredAt', 'lastAttemptAt', 'problem', 'startedAt', 'missing', 'channels', 'options']);

/** Vrai si seul le suivi a bougé : inutile de reposer l'alarme. */
export function onlyBookkeepingChanged(before: unknown, after: unknown): boolean {
  if (!before || !after) return false;
  const a = before as Record<string, unknown>;
  const b = after as Record<string, unknown>;
  if (isStopped(a) !== isStopped(b)) return false; // planning remis en route
  // `startedAt` posé la première fois = suivi ; changé ensuite = l'utilisateur a enregistré de nouveau.
  if (a.startedAt !== undefined && a.startedAt !== b.startedAt) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => BOOKKEEPING.has(k) || a[k] === b[k]);
}

const isChannelRef = (c: unknown): boolean => {
  const o = c as Record<string, unknown> | null;
  return typeof o?.id === 'string' && typeof o.name === 'string';
};
const isBackupOptions = (v: unknown): boolean => {
  const o = v as Record<string, unknown> | null;
  return Array.isArray(o?.formats) && Array.isArray(o.zones) && typeof o.media === 'object' && o.media !== null;
};

/** Valide la forme d'un payload lu depuis storage (corruption-safe). */
export function isScheduledExport(v: unknown): v is ScheduledExport {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  // `lastFiredAt` est optionnel : on accepte absent ou number positif.
  const lastOk = o.lastFiredAt === undefined
    || (typeof o.lastFiredAt === 'number' && o.lastFiredAt > 0);
  return (
    typeof o.guildId === 'string'
    && o.guildId.length > 0
    && typeof o.guildName === 'string'
    && (o.frequency === 'daily' || o.frequency === 'weekly')
    && typeof o.hourUtc === 'number'
    && Number.isInteger(o.hourUtc)
    && o.hourUtc >= 0
    && o.hourUtc <= 23
    && lastOk
    && (o.channels === undefined || (Array.isArray(o.channels) && o.channels.length > 0 && o.channels.every(isChannelRef)))
    && (o.options === undefined || isBackupOptions(o.options))
    && (o.missing === undefined || Array.isArray(o.missing))
    && [o.startedAt, o.lastAttemptAt].every((n) => n === undefined || typeof n === 'number')
    && (o.problem === undefined || (SCHEDULE_PROBLEMS as readonly unknown[]).includes(o.problem))
  );
}

/**
 * Interface minimale `chrome.storage.local` utilisée par ce module —
 * permet de mocker en test sans dépendre de `@types/chrome` runtime.
 */
export interface StorageLike {
  get(keys: string | string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
}

/**
 * Interface minimale `chrome.alarms` utilisée par ce module.
 */
export interface AlarmsLike {
  create(name: string, info: { when?: number; periodInMinutes?: number }): void;
  clear(name: string): Promise<boolean>;
}

/** Lit le planning courant depuis `chrome.storage.local`. */
export async function loadSchedule(
  storage: StorageLike,
): Promise<ScheduledExport | null> {
  const r = await storage.get(SCHEDULE_STORAGE_KEY);
  const raw = r[SCHEDULE_STORAGE_KEY];
  return isScheduledExport(raw) ? raw : null;
}

/**
 * Écrit le planning dans `chrome.storage.local`. Passer `null` supprime
 * la clé — c'est la voie unique pour désactiver la planification.
 */
export async function saveSchedule(
  storage: StorageLike,
  schedule: ScheduledExport | null,
): Promise<void> {
  if (schedule === null) {
    await storage.remove(SCHEDULE_STORAGE_KEY);
    return;
  }
  if (!isScheduledExport(schedule)) {
    throw new Error('saveSchedule : payload invalide');
  }
  await storage.set({ [SCHEDULE_STORAGE_KEY]: schedule });
}

const DAY_MS = 24 * 60 * 60 * 1000;
const periodOf = (s: ScheduledExport): number => (s.frequency === 'weekly' ? 7 : 1) * DAY_MS;

/**
 * Première échéance du calendrier : l'heure choisie, le jour où le planning a été enregistré, ou un cycle plus tard
 * si elle était déjà passée. Tout le reste s'en déduit par nombre entier de cycles. Avant, chaque réveil recalculait
 * depuis « maintenant » : un planning hebdomadaire partait tous les jours si le navigateur était ouvert avant
 * l'heure, ou jamais s'il l'était après (trouvé le 23/12/2026).
 */
function firstFireTime(schedule: ScheduledExport, now: number): number {
  const start = schedule.startedAt ?? schedule.lastFiredAt ?? now;
  const slot = new Date(start);
  slot.setUTCHours(schedule.hourUtc, 0, 0, 0);
  return slot.getTime() > start ? slot.getTime() : slot.getTime() + periodOf(schedule);
}

/** Prochaine échéance STRICTEMENT après `now`. Pure : `now` est injectable. */
export function computeNextFireTime(schedule: ScheduledExport, now: number): number {
  const first = firstFireTime(schedule, now);
  if (first > now) return first;
  const period = periodOf(schedule);
  return first + (Math.floor((now - first) / period) + 1) * period;
}

/** Une échéance est passée sans que rien ne soit parti (ordinateur éteint, Discord fermé). */
export function isDue(schedule: ScheduledExport, now: number): boolean {
  if (isStopped(schedule)) return false;
  const last = computeNextFireTime(schedule, now) - periodOf(schedule);
  if (last < firstFireTime(schedule, now)) return false;
  return last > Math.max(schedule.lastFiredAt ?? 0, schedule.lastAttemptAt ?? 0);
}

/**
 * (Dé)programme l'alarme `chrome.alarms` selon le planning courant.
 * Passer `null` supprime l'alarme. Sûr à appeler plusieurs fois : Chrome
 * écrase une alarme du même nom à chaque `create()`.
 *
 * `now` injectable pour les tests ; en prod on passe `Date.now()`.
 */
export async function installAlarmFor(
  alarms: AlarmsLike,
  schedule: ScheduledExport | null,
  now: number = Date.now(),
): Promise<void> {
  // On efface systématiquement avant de recréer : si la fréquence change
  // sans changer le nom, `create()` recouvre déjà l'ancienne, mais un
  // `clear()` explicite garantit qu'on passe par un état propre même
  // sur les implémentations qui auraient conservé un periodInMinutes
  // résiduel.
  await alarms.clear(SCHEDULED_EXPORT_ALARM_NAME);
  if (schedule === null || isStopped(schedule)) return;

  const when = computeNextFireTime(schedule, now);
  const periodInMinutes = schedule.frequency === 'weekly'
    ? 7 * 24 * 60
    : 24 * 60;
  alarms.create(SCHEDULED_EXPORT_ALARM_NAME, { when, periodInMinutes });
}
