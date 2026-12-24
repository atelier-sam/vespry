/**
 * Fenêtre « Supprimer des messages » : les messages cochés dans l'aperçu.
 *
 * Elle passe par le moteur du ménage (`docs/MENAGE.md`), comme l'onglet
 * « Ménage » : un plan d'abord, qui écarte les messages des autres et les
 * épinglés, puis l'action sur ce plan et sur rien d'autre, après le mot tapé.
 *
 * Le ménage préparé ici est oublié si on ferme sans le lancer. Lancé puis mis
 * en pause, il reste dans l'onglet « Ménage », où il se reprend.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { processedOf, stopKey, type CleanupView } from '../../engine/cleanup-types';
import type { RemoteController } from '../../ui/remote-controller';
import type { RawChannel, RawGuild } from '../../engine/types';
import { currentLocale, t } from '../../ui/i18n';
import { confirmWordMatches } from '../../ui/confirm-word';
import { skippedOf } from './cleanup-form';
import { PaceSetting } from './PaceSetting';

interface Props {
  controller: RemoteController;
  guild: RawGuild;
  isDm: boolean;
  channel: RawChannel;
  /** Ids des messages cochés (issus de `manualSel`), lus à l'ouverture. */
  messageIds: string[];
  onClose: () => void;
  /** La suppression est lancée : l'overlay vide la sélection concernée. */
  onConfirmed: () => void;
}

export function PurgeModal({
  controller, guild, isDm, channel, messageIds, onClose, onConfirmed,
}: Props): JSX.Element {
  const confirmWord = t('purge.confirm_word');
  const channelName = channel.name ?? t('clean.unknown_channel');
  const [typed, setTyped] = useState('');
  const [planId, setPlanId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const closed = useRef(false);

  const errorText = (code: string): string =>
    code === 'unreachable' ? t('clean.unreachable') : t(`cleanup.error.${code}`);

  // Le plan se fait une fois, sur la sélection vue à l'ouverture.
  useEffect(() => {
    const picked = [{ id: channel.id, name: channelName, type: channel.type }];
    void controller.planCleanup({
      action: 'delete',
      scope: isDm
        ? { kind: 'dm', channels: picked }
        : { kind: 'guild', guildId: guild.id, guildName: guild.name, channels: picked },
      filters: { keepPinned: true },
      messageIds,
    }).then((r) => {
      if ('error' in r) setError(errorText(r.error));
      else if (closed.current) void controller.deleteCleanup(r.id);
      else setPlanId(r.id);
    });
    return () => { closed.current = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const job: CleanupView | null = controller.cleanups.find((c) => c.id === planId) ?? null;
  const acting = job?.phase === 'run';
  const running = acting && job?.status === 'running';
  const finished = job?.status === 'completed' || job?.status === 'partial';
  const total = job?.counts.found ?? 0;

  function close(): void {
    // En pleine suppression, une fermeture ferait croire qu'elle s'arrête.
    if (running || submitting) return;
    closed.current = true;
    if (job && (!acting || finished)) void controller.deleteCleanup(job.id);
    onClose();
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent): void {
      if (e.key === 'Escape') close();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  async function command(run: Promise<string | null>): Promise<boolean> {
    setError(null);
    const code = await run;
    if (code) setError(errorText(code));
    return code === null;
  }

  // Verrou d'arrêt posé (Discord a refusé) : pas de suppression tant que
  // l'utilisateur n'a pas levé le verrou depuis le bandeau du panneau.
  const canConfirm = job?.status === 'planned' && total > 0 && !submitting && controller.halt === null
    && confirmWordMatches(typed, confirmWord, currentLocale());

  async function onConfirm(): Promise<void> {
    if (!canConfirm || !job) return;
    setSubmitting(true);
    try {
      if (await command(controller.startCleanup(job.id))) onConfirmed();
    } finally {
      setSubmitting(false);
    }
  }

  const notMine = job?.counts.skipped['not-mine'] ?? 0;
  const pinned = job?.counts.skipped.pinned ?? 0;
  const others = job ? skippedOf(job.counts) - notMine - pinned : 0;

  return (
    <div class="v-modal-bd" onClick={close}>
      <div class="v-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div class="v-modal-hd">
          <span class="v-modal-title">{t('purge.modal_title')}</span>
          {!running && <span class="v-modal-x" onClick={close}>×</span>}
        </div>

        <div class="v-modal-body">
          {!error && (!job || job.status === 'planning') && <p class="v-help">{t('clean.searching', { n: total })}</p>}

          {job?.status === 'planned' && (
            <>
              {total > 0
                ? <p class="v-modal-warn">{t('purge.body', { n: total, channel: channelName })}</p>
                : <p class="v-help">{t('clean.found', { n: 0 })}</p>}
              {notMine > 0 && <p class="v-help">{t('purge.not_mine', { n: notMine })}</p>}
              {pinned > 0 && <p class="v-help">{t('purge.pinned', { n: pinned })}</p>}
              {others > 0 && <p class="v-help">{t('purge.other', { n: others })}</p>}
            </>
          )}

          {job?.status === 'planned' && total > 0 && (
            <>
              {/* La suppression en série est l'usage le plus surveillé par
                  Discord : le risque est dit ici, à chaque fois. */}
              <p class="v-modal-risk"><b>{t('tos.sanctions')}</b></p>
              <p class="v-modal-risk">{t('purge.risk')} {t('tos.no_guarantee')}</p>
              <PaceSetting controller={controller} />
              {controller.halt && (
                <p class="v-modal-risk v-stop-reason" role="alert">{t(`stop.${controller.halt}`)}</p>
              )}
              <p class="v-modal-confirm-help">{t('purge.confirm_help', { word: confirmWord })}</p>
              <input
                class="v-input v-modal-confirm-input"
                type="text"
                value={typed}
                placeholder={confirmWord}
                onInput={(e) => setTyped((e.target as HTMLInputElement).value)}
                autoFocus
              />
            </>
          )}

          {job && acting && (
            <div class="v-purge-progress">
              <div class="v-purge-counts">{t('clean.progress', { done: processedOf(job.counts), total })}</div>
              <progress class="v-clean-progress" max={total || 1} value={processedOf(job.counts)} />
              <p class="v-help">
                {t('clean.summary', {
                  done: job.counts.done,
                  gone: job.counts.gone,
                  kept: job.counts.spared,
                  refused: job.counts.refused,
                  failed: job.counts.failed,
                })}
              </p>
              {running && <p class="v-help">{t('clean.keep_open')}</p>}
              {job.log.length > 0 && <pre class="v-purge-log">{job.log.slice(-6).join('\n')}</pre>}
            </div>
          )}

          {job?.waiting && job.waiting !== 'pace' && (
            <p class="v-help">{t(job.waiting === 'export' ? 'clean.waiting_export' : 'clean.waiting_rest')}</p>
          )}
          {job?.stop && <p class="v-modal-risk v-stop-reason" role="alert">{t(stopKey(job.stop))}</p>}
          {error && <p class="v-modal-risk v-stop-reason" role="alert">{error}</p>}
        </div>

        <div class="v-modal-foot">
          {!running && (
            <button type="button" class="v-btn v-btn-ghost" onClick={close}>
              {acting || error ? t('purge.close') : t('purge.cancel')}
            </button>
          )}
          {job && running && (
            <button type="button" class="v-btn v-btn-ghost" onClick={() => { void command(controller.pauseCleanup(job.id)); }}>
              {t('clean.pause')}
            </button>
          )}
          {job?.status === 'paused' && (
            <button type="button" class="v-btn" onClick={() => { void command(controller.resumeCleanup(job.id)); }}>
              {t('queue.resume')}
            </button>
          )}
          {job?.status === 'planned' && total > 0 && (
            <button type="button" class="v-btn v-btn-danger" disabled={!canConfirm} onClick={() => { void onConfirm(); }}>
              {submitting ? '…' : t('purge.button', { n: total })}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
