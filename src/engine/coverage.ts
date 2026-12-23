/**
 * Jusqu'où chaque salon a déjà été enregistré, sans trou.
 *
 * Avant, l'export incrémental repartait de la date du dernier export du SERVEUR : exporter un seul salon à la main
 * faisait perdre, sans rien dire, les messages des autres salons depuis la sauvegarde précédente ; et un salon en
 * échec n'était jamais rattrapé (trouvé le 23/12/2026). Le calcul se fait donc par salon, et il vérifie la chaîne :
 * un run qui commence APRÈS la fin connue laisse un trou et ne compte pas. Les trous des anciennes versions se
 * réparent ainsi au passage suivant.
 */
import type { CheckpointStore } from './checkpoint-store';
import type { ChannelProgress, ExportRun } from './checkpoint-types';
import type { Snowflake } from './types';

/**
 * `backup` : ne compter que les sauvegardes automatiques, pour que leurs archives forment une suite complète même si
 * l'utilisateur exporte à la main entre deux. Les runs d'avant cette distinction (`origin` absent) comptent.
 */
export type CoverageScope = 'all' | 'backup';

export function coveredUntil(
  history: { run: ExportRun; channels: ChannelProgress[] }[],
  scope: CoverageScope,
): Map<Snowflake, number> {
  const covered = new Map<Snowflake, number>();
  const usable = history
    .filter(({ run }) =>
      (run.status === 'completed' || run.status === 'partial')
      && run.options.zones.length === 0 // un export filtré n'a pas tout pris
      && (scope === 'all' || run.origin !== 'user'))
    .sort((a, b) => a.run.createdAt - b.run.createdAt);
  for (const { run, channels } of usable) {
    for (const ch of channels) {
      if (ch.status !== 'done') continue;
      const from = ch.sinceMs ?? run.options.sinceMs;
      const known = covered.get(ch.channelId);
      if (from !== undefined && (known === undefined || known < from)) continue;
      covered.set(ch.channelId, run.createdAt);
    }
  }
  return covered;
}

export async function loadCoverage(
  store: CheckpointStore, guildId: Snowflake, scope: CoverageScope,
): Promise<Map<Snowflake, number>> {
  const runs = (await store.listRuns()).filter((r) => r.guildId === guildId);
  return coveredUntil(
    await Promise.all(runs.map(async (run) => ({ run, channels: await store.getChannels(run.id) }))),
    scope,
  );
}
