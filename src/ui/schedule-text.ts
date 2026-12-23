/** Textes d'une sauvegarde automatique, communs aux notifications, au panneau et au popup. */
import type { ScheduleNews } from '../engine/schedule-host';
import { isStopped, type ScheduleProblem, type ScheduledExport } from '../engine/scheduler';
import { t } from './i18n';

const PROBLEM_KEYS: Record<ScheduleProblem, string> = {
  gone: 'backup.gone', 'no-channels': 'backup.no_channels', 'signed-out': 'backup.signed_out',
  refused: 'backup.refused', unfinished: 'backup.unfinished', error: 'backup.error',
};

export const problemText = (p: ScheduleProblem): string => t(PROBLEM_KEYS[p]);

export function missingText(s: ScheduledExport): string {
  const names = (s.missing ?? []).map((id) => `#${s.channels?.find((c) => c.id === id)?.name ?? id}`);
  return t('backup.channel_gone', { names: names.join(', ') });
}

export function scheduleNotice(news: ScheduleNews, s: ScheduledExport): [title: string, body: string] {
  const title = (key: string): string => `${t(key)} · ${s.guildName}`;
  if (news === 'no-tab') return [title('backup.waiting_title'), t('backup.waiting')];
  if (news === 'channel-gone') return [title('backup.on'), missingText(s)];
  return [title(isStopped({ problem: news }) ? 'backup.stopped' : 'backup.failed'), problemText(news)];
}
