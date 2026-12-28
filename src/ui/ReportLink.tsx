/**
 * « Signaler un problème » : un clic propose Discord ou GitHub.
 *
 * Pourquoi un choix : GitHub demande un compte que la plupart des personnes n'ont pas, alors que toutes ont un
 * compte Discord. Le rapport (noms masqués) est le même des deux côtés, raccourci pour tenir dans un message.
 */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { reportProblem, type ReportOutcome, type ReportTarget } from '../diagnostics';
import { DISCORD_INVITE } from '../version';
import { t } from './i18n';

const DONE_KEY = {
  clipboard: 'report.copied',
  issue: 'report.opened',
  'issue-truncated': 'report.truncated',
  discord: 'report.discord_done',
  'discord-failed': 'report.discord_failed',
} as const satisfies Record<ReportOutcome, string>;

export function ReportLink({
  summary,
  log,
  label,
  names = [],
  channelNames = [],
  class: cls = 'v-link',
}: {
  summary: string;
  log: string[];
  label: string;
  /** Noms à masquer dans le rapport public (nom du serveur). */
  names?: readonly string[];
  /** Noms exacts des salons de la tâche, masqués en entier. */
  channelNames?: readonly string[];
  class?: string;
}): JSX.Element {
  const [choosing, setChoosing] = useState(false);
  const [done, setDone] = useState<ReportOutcome | null>(null);

  function send(target: ReportTarget, e: MouseEvent): void {
    e.stopPropagation();
    setChoosing(false);
    void reportProblem(summary, log, names, channelNames, target).then((r) => {
      setDone(r);
      // Après une copie pour Discord, la consigne et le lien restent : il reste un collage à faire.
      if (r !== 'discord') setTimeout(() => setDone(null), r === 'issue' || r === 'clipboard' ? 3000 : 8000);
    });
  }

  if (done === 'discord') {
    return (
      <span class="v-report-done" role="status">
        {t(DONE_KEY[done])}{' '}
        <a class={cls} href={DISCORD_INVITE} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
          {t('report.discord_open')}
        </a>
      </span>
    );
  }
  if (done) return <span class={cls} role="status">{t(DONE_KEY[done])}</span>;
  if (!choosing) {
    return (
      <button type="button" class={`${cls} v-report-btn`} onClick={(e) => { e.stopPropagation(); setChoosing(true); }}>
        {label}
      </button>
    );
  }
  return (
    <span class="v-report-choice">
      <button type="button" class={`${cls} v-report-btn`} onClick={(e) => send('discord', e)}>{t('report.on_discord')}</button>
      {' · '}
      <button type="button" class={`${cls} v-report-btn`} onClick={(e) => send('github', e)}>{t('report.on_github')}</button>
    </span>
  );
}
