/**
 * Déroulé d'une sauvegarde planifiée côté hôte : service worker (Chrome) et event page (Firefox) l'utilisent tous
 * les deux, pour ne plus tenir deux copies de la même logique.
 *
 * Trois moments peuvent la déclencher : l'alarme, le démarrage du navigateur (échéance manquée, ordinateur éteint) et
 * l'ouverture d'un onglet Discord. Une seule question décide : `isDue`.
 */
import {
  SCHEDULE_PROBLEMS, installAlarmFor, isDue, loadSchedule, saveSchedule,
  type AlarmsLike, type ScheduleProblem, type ScheduledExport, type StorageLike,
} from './scheduler';

/** `no-tab` : aucun onglet Discord prêt. L'échéance reste due, elle partira à l'ouverture du prochain. */
export type FireOutcome = 'queued' | 'no-tab' | ScheduleProblem;

export interface ScheduleHost {
  storage: StorageLike;
  alarms: AlarmsLike;
  fire(schedule: ScheduledExport): Promise<FireOutcome>;
  notify(outcome: Exclude<FireOutcome, 'queued'>, schedule: ScheduledExport): void;
  now?(): number;
}

export type ScheduleTrigger = 'alarm' | 'startup' | 'tab';

/** Un seul passage à la fois : deux onglets prêts ensemble ne lancent pas deux sauvegardes. */
let chain: Promise<unknown> = Promise.resolve();

export function runDueSchedule(host: ScheduleHost, trigger: ScheduleTrigger): Promise<void> {
  const turn = chain.then(() => attempt(host, trigger));
  chain = turn.catch(() => undefined);
  return turn;
}

async function attempt(host: ScheduleHost, trigger: ScheduleTrigger): Promise<void> {
  const now = host.now?.() ?? Date.now();
  const schedule = await loadSchedule(host.storage);
  if (!schedule || !isDue(schedule, now)) return;
  const outcome = await host.fire(schedule);
  // Au démarrage et à l'ouverture d'un onglet, « pas encore prêt » est normal : seule l'alarme le signale.
  if (outcome === 'no-tab') {
    if (trigger === 'alarm') host.notify(outcome, schedule);
    return;
  }
  // L'utilisateur a pu changer ou arrêter le planning pendant l'essai : son choix gagne.
  const current = await loadSchedule(host.storage);
  if (!current || current.guildId !== schedule.guildId || current.startedAt !== schedule.startedAt) return;
  const { problem: _previous, ...rest } = current;
  if (outcome === 'queued') {
    await saveSchedule(host.storage, { ...rest, lastFiredAt: now, lastAttemptAt: now });
    return;
  }
  await saveSchedule(host.storage, { ...rest, lastAttemptAt: now, problem: outcome });
  if (outcome === 'gone') await installAlarmFor(host.alarms, null);
  host.notify(outcome, schedule);
}

/** Au réveil : fixe l'origine du calendrier si elle manque, puis repose l'alarme. */
export async function syncSchedule(host: Pick<ScheduleHost, 'storage' | 'alarms' | 'now'>): Promise<void> {
  const now = host.now?.() ?? Date.now();
  let schedule = await loadSchedule(host.storage);
  if (schedule && schedule.startedAt === undefined) {
    schedule = { ...schedule, startedAt: schedule.lastFiredAt ?? now };
    await saveSchedule(host.storage, schedule);
  }
  await installAlarmFor(host.alarms, schedule, now);
}

/** Réponse de `scheduled-export-fire` → issue. Un texte inconnu (moteur injoignable) devient `error`. */
export function toOutcome(result: { ok: boolean; error?: string | undefined }): FireOutcome {
  if (result.ok) return 'queued';
  const known: readonly string[] = ['no-tab', ...SCHEDULE_PROBLEMS];
  return known.includes(result.error ?? '') ? (result.error as FireOutcome) : 'error';
}

/** Titre et texte de la notification. */
export function scheduleNotice(outcome: Exclude<FireOutcome, 'queued'>, guild: string): [title: string, body: string] {
  switch (outcome) {
    case 'no-tab': return ['Sauvegarde en attente', `${guild} : ouvre Discord pour la lancer.`];
    case 'gone': return ['Sauvegarde arrêtée', `Vespry n’a plus accès à ${guild} : serveur supprimé, ou tu n’en fais plus partie.`];
    case 'signed-out': return ['Sauvegarde impossible', `${guild} : reconnecte-toi à Discord.`];
    case 'refused': return ['Sauvegarde reportée', `${guild} : Discord a refusé. Prochain essai à la prochaine échéance.`];
    case 'unfinished': return ['Sauvegarde déjà en cours', `${guild} : la précédente n’est pas terminée.`];
    case 'error': return ['Sauvegarde impossible', `${guild} : nouvel essai à la prochaine échéance.`];
  }
}
