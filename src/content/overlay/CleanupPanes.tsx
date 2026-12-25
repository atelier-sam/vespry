/**
 * Onglet « Ménage » : les deux colonnes de droite (ce qui a été trouvé, les réglages).
 *
 * Les serveurs et les salons se choisissent dans les mêmes colonnes que pour un export : rien à réapprendre.
 * Le moteur travaille en deux temps (chercher, puis agir) et l'écran suit le dernier ménage qu'il diffuse
 * (cf. `docs/MENAGE.md`).
 *
 * La copie demandée avant d'effacer est un export ordinaire. Le ménage n'est lancé qu'une fois cette copie
 * COMPLÈTE : une copie ratée ne doit jamais laisser partir une suppression. Écran fermé entre-temps = rien n'est
 * lancé, la liste reste prête.
 */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  processedOf, stopKey,
  type CleanupAction, type CleanupChannel, type CleanupRequest, type CleanupSample, type CleanupScope, type CleanupView,
} from '../../engine/cleanup-types';
import { ALL_MEDIA } from '../../engine/checkpoint-types';
import type { RawChannel, RawGuild } from '../../engine/types';
import { confirmWordMatches } from '../../ui/confirm-word';
import { currentLocale, t } from '../../ui/i18n';
import { formatLocale } from '../../ui/locale-format';
import type { RemoteController } from '../../ui/remote-controller';
import { OwlMark } from '../../ui/icons';
import { Segmented } from './BackupView';
import { channelsToCopy, copyStep, saveThenStart } from './cleanup-copy';
import { confirmableView, filterLines, readFilters, skippedOf } from './cleanup-form';
import { PaceSetting } from './PaceSetting';

/** Copie en cours avant le ménage. `runId` : la tâche d'export créée pour elle, null tant que le moteur n'a pas répondu. */
interface Copying {
  jobId: string;
  runId: string | null;
}

function duration(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  const unit = (value: number, name: 'hour' | 'minute'): string =>
    new Intl.NumberFormat(formatLocale(), { style: 'unit', unit: name, unitDisplay: 'short' }).format(value);
  if (minutes < 60) return unit(minutes, 'minute');
  return `${unit(Math.floor(minutes / 60), 'hour')} ${unit(minutes % 60, 'minute')}`;
}

const where = (scope: CleanupScope): string => {
  if (scope.kind === 'guild' && scope.channels === 'all') return scope.guildName;
  const names = (scope.channels as CleanupChannel[]).map((c) => c.name);
  const shown = names.slice(0, 3).join(', ');
  return names.length > 3 ? `${shown} +${names.length - 3}` : shown;
};

const channelLabel = (c: RawChannel): string =>
  c.name ?? c.recipients?.map((r) => r.global_name ?? r.username).join(', ') ?? c.id;

export function CleanupPanes({ controller, guild, isDm, channels, selected, totalChannels }: {
  controller: RemoteController;
  guild: RawGuild | null;
  isDm: boolean;
  channels: RawChannel[];
  selected: Set<string>;
  totalChannels: number;
}): JSX.Element {
  const [action, setAction] = useState<CleanupAction>('delete');
  const [replacement, setReplacement] = useState('.');
  const [after, setAfter] = useState('');
  const [before, setBefore] = useState('');
  const [keyword, setKeyword] = useState('');
  const [hasAttachment, setHasAttachment] = useState(false);
  const [hasLink, setHasLink] = useState(false);
  const [keepPinned, setKeepPinned] = useState(true);
  const [copyFirst, setCopyFirst] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Id du ménage que la fenêtre de confirmation montre : elle ne vaut que pour lui. */
  const [confirming, setConfirming] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [copying, setCopying] = useState<Copying | null>(null);
  /** Copie dont l'enregistrement est lancé : une seule fois par copie. */
  const starting = useRef<string | null>(null);
  const afterInput = useRef<HTMLInputElement>(null);
  const beforeInput = useRef<HTMLInputElement>(null);
  /** Ménage qui attend sa copie ; null dès qu'on abandonne ou que l'écran se ferme. */
  const awaited = useRef<string | null>(null);
  useEffect(() => () => { awaited.current = null; }, []);

  const job: CleanupView | null = controller.cleanups[controller.cleanups.length - 1] ?? null;
  const picked = channels.filter((c) => selected.has(c.id));
  const wholeServer = !isDm && picked.length > 0 && selected.size >= totalChannels;
  // La copie porte sur le serveur et les salons DU PLAN, pas sur ce qui est à l'écran au moment du clic.
  const onPlanScreen = !!job && !!guild && (job.scope.kind === 'dm' ? isDm : !isDm && job.scope.guildId === guild.id);
  const wantsCopy = copyFirst && !!job && job.action !== 'unreact';
  const copyBlocked = wantsCopy && !onPlanScreen;
  const errorText = (code: string): string => {
    if (code === 'unreachable') return t('clean.unreachable');
    if (code === 'copy') return t('clean.copy_failed');
    return code === 'bad-date' ? t('clean.bad_date') : t(`cleanup.error.${code}`);
  };

  // Un autre ménage est arrivé, ou celui-ci n'attend plus de confirmation : ce
  // que la fenêtre montrait n'est plus vrai, le mot déjà tapé ne vaut plus rien.
  const toConfirm = confirmableView(confirming, controller.cleanups);
  useEffect(() => {
    if (confirming !== null && !toConfirm) closeConfirm();
  }, [confirming, toConfirm === null]);

  function closeConfirm(): void {
    setConfirming(null);
    setTyped('');
  }

  function stopCopying(): void {
    awaited.current = null;
    setCopying(null);
  }

  // La copie finie, le ménage part. Copie incomplète : on s'arrête là.
  const copy = copying
    ? controller.queue.find((q) => q.runId === copying.runId) ?? null
    : null;
  const sawPacking = useRef(false);
  useEffect(() => {
    if (!copying || !copy || starting.current === copy.runId) return;
    if (copy.zipPacking) sawPacking.current = true;
    const step = copyStep(copy, sawPacking.current);
    if (step === 'wait') return;
    if (step === 'abort') {
      stopCopying();
      setError(t('clean.copy_failed'));
      return;
    }
    starting.current = copy.runId;
    const { jobId } = copying;
    // Le .zip est entier sur le disque AVANT la première suppression.
    void saveThenStart(
      () => controller.downloadZip(copy.runId),
      () => awaited.current === jobId,
      () => controller.startCleanup(jobId),
    ).then((code) => {
      if (awaited.current !== jobId) return;
      stopCopying();
      if (code) setError(errorText(code));
    });
  }, [controller, copying, copy?.status, copy?.zipPacking, copy?.zipReady]);

  async function search(): Promise<void> {
    if (!guild || picked.length === 0 || busy) return;
    const list: CleanupChannel[] = picked.map((c) => ({ id: c.id, name: channelLabel(c), type: c.type }));
    const filters = readFilters({
      after: afterInput.current, before: beforeInput.current, keyword, hasAttachment, hasLink, keepPinned,
    });
    if (filters === 'bad-date') {
      setError(errorText(filters));
      return;
    }
    const request: CleanupRequest = {
      action,
      scope: isDm
        ? { kind: 'dm', channels: list }
        : { kind: 'guild', guildId: guild.id, guildName: guild.name, channels: wholeServer ? 'all' : list },
      filters,
      ...(action === 'edit' && { replacement }),
    };
    setBusy(true);
    setError(null);
    const result = await controller.planCleanup(request);
    setBusy(false);
    if ('error' in result) setError(errorText(result.error));
  }

  async function command(run: Promise<string | null>): Promise<void> {
    setError(null);
    const code = await run;
    if (code) setError(errorText(code));
  }

  async function confirm(view: CleanupView): Promise<void> {
    closeConfirm();
    if (!wantsCopy) {
      await command(controller.startCleanup(view.id));
      return;
    }
    // Copie demandée mais impossible d'ici : surtout ne pas effacer sans elle.
    if (copyBlocked || !guild) {
      setError(t('clean.copy_elsewhere'));
      return;
    }
    setError(null);
    sawPacking.current = false;
    awaited.current = view.id;
    setCopying({ jobId: view.id, runId: null });
    const period = view.filters.afterMs !== undefined || view.filters.beforeMs !== undefined
      ? [{
          kind: 'period' as const,
          ...(view.filters.afterMs !== undefined && { afterMs: view.filters.afterMs }),
          ...(view.filters.beforeMs !== undefined && { beforeMs: view.filters.beforeMs }),
        }]
      : [];
    const runId = await controller.enqueue(guild, channelsToCopy(view.foundIn, channels), { ...ALL_MEDIA }, {
      // Les fils concernés sont déjà nommés dans `foundIn`.
      includeThreads: false,
      zones: period,
      zoneMode: 'all',
      partitionSize: 0,
      formats: ['html', 'json'],
    });
    if (!runId) {
      stopCopying();
      setError(t('clean.unreachable'));
      return;
    }
    // Abandonné entre-temps : la copie se finit, le ménage ne part pas.
    setCopying((now) => (now?.jobId === view.id ? { jobId: view.id, runId } : now));
  }

  const total = job?.counts.found ?? 0;
  const done = job ? processedOf(job.counts) : 0;
  const finished = job?.status === 'completed' || job?.status === 'partial';
  const found = job ? t(job.action === 'unreact' ? 'clean.found_react' : 'clean.found', { n: total }) : '';
  const word = !job || job.action === 'delete' ? t('purge.confirm_word') : t(`clean.word_${job.action}`);
  const skipped = job ? skippedOf(job.counts) : 0;
  const channelOf = (m: CleanupSample): string => {
    const name = m.channelName
      ?? job?.foundIn.find((c) => c.id === m.channelId && c.name !== c.id)?.name
      ?? channels.find((c) => c.id === m.channelId)?.name;
    if (!name) return t('clean.unknown_channel');
    return job?.scope.kind === 'dm' ? name : `#${name}`;
  };
  const goLabel = (view: CleanupView): string => t(`clean.go_${view.action}`, { n: view.counts.found });

  return (
    <>
      <div class="v-chat">
        <div class="v-chat-hd">
          <span class="v-name">{job ? where(job.scope) : t('tab.cleanup')}</span>
          {job && total > 0 && <span class="v-clean-count">{found}</span>}
        </div>
        {!job ? (
          <div class="v-empty">
            <OwlMark class="v-mark" />
            <b>{t('clean.intro_title')}</b>
            <span>{t('clean.intro')}</span>
          </div>
        ) : (
          <div class="v-msglist">
            {job.status === 'planning' && <p class="v-help">{t('clean.searching', { n: total })}</p>}
            {job.status === 'planned' && total === 0 && <p class="v-help">{t('clean.nothing')}</p>}
            {job.incomplete && <p class="v-modal-risk">{t('clean.incomplete')}</p>}
            {total > job.sample.length && (
              <p class="v-help">{t('clean.sample', { n: job.sample.length, total })}</p>
            )}
            {job.sample.map((m) => (
              <div class="v-clean-msg" key={`${m.messageId}-${m.emoji?.name ?? ''}`}>
                <div class="v-clean-when">
                  {new Date(m.timestampMs).toLocaleString(formatLocale(), { dateStyle: 'medium', timeStyle: 'short' })}
                  {` · ${channelOf(m)}`}
                </div>
                <div>
                  {job.action === 'edit' ? <><s>{m.text}</s> <ins>{job.replacement}</ins></> : m.text}
                  {m.attachments > 0 && <span class="v-clean-tag">📎 {m.attachments}</span>}
                  {m.emoji && <span class="v-clean-tag">{m.emoji.name}</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div class="v-side">
        <div class="v-side-hd"><span>{t('tab.cleanup')}</span></div>
        <div class="v-side-body">
          {!job && (
            <>
              <div class="v-field">
                <Segmented
                  label={t('tab.cleanup')}
                  value={action}
                  options={[
                    ['delete', t('clean.action_delete')],
                    ['edit', t('clean.action_edit')],
                    ['unreact', t('clean.action_react')],
                  ]}
                  onChange={setAction}
                />
              </div>
              {action === 'edit' && (
                <div class="v-field">
                  <label>{t('clean.replacement')}</label>
                  <input
                    class="v-input"
                    type="text"
                    maxLength={2000}
                    value={replacement}
                    onInput={(e) => setReplacement((e.target as HTMLInputElement).value)}
                    onKeyDown={(e) => e.stopPropagation()}
                  />
                </div>
              )}
              <div class="v-field">
                <label>{t('clean.period')}</label>
                <div class="v-clean-dates">
                  <input ref={afterInput} class="v-input" type="date" value={after} onInput={(e) => setAfter((e.target as HTMLInputElement).value)} />
                  <span>→</span>
                  <input ref={beforeInput} class="v-input" type="date" value={before} onInput={(e) => setBefore((e.target as HTMLInputElement).value)} />
                </div>
              </div>
              <div class="v-field">
                <label>{t('clean.keyword')}</label>
                <input
                  class="v-input"
                  type="text"
                  maxLength={100}
                  placeholder={t('clean.optional')}
                  value={keyword}
                  onInput={(e) => setKeyword((e.target as HTMLInputElement).value)}
                  onKeyDown={(e) => e.stopPropagation()}
                />
              </div>
              <div class="v-field">
                <div class="v-mchips">
                  <Chip on={hasAttachment} onToggle={() => setHasAttachment(!hasAttachment)} label={t('clean.has_attachment')} />
                  <Chip on={hasLink} onToggle={() => setHasLink(!hasLink)} label={t('clean.has_link')} />
                  <Chip on={keepPinned} onToggle={() => setKeepPinned(!keepPinned)} label={t('clean.keep_pinned')} />
                </div>
              </div>
              <PaceSetting controller={controller} />
              {!isDm && !wholeServer && picked.length > 0 && <p class="v-help">{t('clean.threads_hint')}</p>}
            </>
          )}

          {job && <FilterSummary view={job} />}
          {job && skipped > 0 && <p class="v-help">{t('clean.skipped', { n: skipped })}</p>}

          {job && job.status === 'planned' && total > 0 && !copying && (
            <>
              {job.action !== 'unreact' && (
                <label class="v-clean-copy">
                  <input type="checkbox" checked={copyFirst} onChange={() => setCopyFirst(!copyFirst)} />
                  <span>{t('clean.copy')}<small>{t('clean.copy_help')}</small></span>
                </label>
              )}
              {copyBlocked && <p class="v-stop-reason">{t('clean.copy_elsewhere')}</p>}
              <PaceSetting controller={controller} />
            </>
          )}

          {job && copying && <p class="v-help">{t('clean.copying')}</p>}

          {job && job.phase === 'run' && (
            <>
              <p>{t('clean.progress', { done, total })}</p>
              <progress class="v-clean-progress" max={total || 1} value={done} />
              <p class="v-help">
                {t('clean.summary', {
                  done: job.counts.done,
                  gone: job.counts.gone,
                  kept: job.counts.spared,
                  refused: job.counts.refused,
                  failed: job.counts.failed,
                })}
              </p>
              {job.status === 'running' && <p class="v-help">{t('clean.keep_open')}</p>}
              {finished && <p class="v-clean-done">{t('clean.done')}</p>}
            </>
          )}

          {job?.waiting && job.waiting !== 'pace' && <p class="v-help">{t(job.waiting === 'export' ? 'clean.waiting_export' : 'clean.waiting_rest')}</p>}
          {job?.stop && <p class="v-stop-reason" role="alert">{t(stopKey(job.stop))}</p>}
        </div>

        <div class="v-side-foot">
          {error && <p class="v-stop-reason" role="alert">{error}</p>}
          {!job ? (
            <>
              <p class="v-launch-sum">
                {picked.length === 0
                  ? t('launch.none')
                  : wholeServer ? t('clean.scope_server') : t('clean.scope', { n: picked.length })}
              </p>
              <button type="button" class="v-btn" disabled={picked.length === 0 || busy} onClick={() => { void search(); }}>
                {t('clean.search')}
              </button>
            </>
          ) : (
            <>
              {job.estimatedMs !== null && job.estimatedMs > 0 && (
                <p class="v-launch-sum">{t('clean.duration', { d: duration(job.estimatedMs) })}</p>
              )}
              {job.status === 'planned' && total > 0 && !copying && (
                <button type="button" class="v-btn v-btn-danger" disabled={controller.halt !== null || copyBlocked} onClick={() => { setTyped(''); setConfirming(job.id); }}>
                  {goLabel(job)}
                </button>
              )}
              {(job.status === 'running' || job.status === 'planning') && (
                <button type="button" class="v-btn v-btn--ghost" onClick={() => { void command(controller.pauseCleanup(job.id)); }}>
                  {t('clean.pause')}
                </button>
              )}
              {job.status === 'paused' && (
                <button type="button" class="v-btn" onClick={() => { void command(controller.resumeCleanup(job.id)); }}>
                  {t('queue.resume')}
                </button>
              )}
              <button
                type="button"
                class="v-btn v-btn--ghost"
                onClick={() => { stopCopying(); void command(controller.deleteCleanup(job.id)); }}
              >
                {finished || (job.status === 'planned' && total === 0) ? t('clean.new') : t('clean.cancel')}
              </button>
            </>
          )}
        </div>
      </div>

      {toConfirm && (
        <div class="v-modal-bd" onClick={closeConfirm}>
          <div class="v-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div class="v-modal-hd"><span class="v-modal-title">{goLabel(toConfirm)}</span></div>
            <div class="v-modal-body">
              <p class="v-modal-warn">{t('clean.confirm_body', { where: where(toConfirm.scope) })}</p>
              <FilterSummary view={toConfirm} />
              {wantsCopy && <p>{t('clean.confirm_copy')}</p>}
              <p class="v-modal-risk"><b>{t('tos.sanctions')}</b></p>
              <p class="v-modal-risk">{t('purge.risk')} {t('tos.no_guarantee')}</p>
              <p class="v-modal-confirm-help">{t('purge.confirm_help', { word })}</p>
              <input
                class="v-input v-modal-confirm-input"
                type="text"
                value={typed}
                autoFocus
                onInput={(e) => setTyped((e.target as HTMLInputElement).value)}
                onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') closeConfirm(); }}
              />
              <div class="v-clean-actions">
                <button type="button" class="v-btn v-btn--ghost" onClick={closeConfirm}>{t('purge.cancel')}</button>
                <button
                  type="button"
                  class="v-btn v-btn-danger"
                  disabled={copyBlocked || !confirmWordMatches(typed, word, currentLocale())}
                  onClick={() => { void confirm(toConfirm); }}
                >
                  {goLabel(toConfirm)}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Les filtres DU PLAN, jamais ceux du formulaire : c'est sur eux que porte la confirmation. */
function FilterSummary({ view }: { view: CleanupView }): JSX.Element {
  return (
    <ul class="v-clean-filters">
      {filterLines(view).map((line) => <li key={line}>{line}</li>)}
    </ul>
  );
}

function Chip({ on, onToggle, label }: { on: boolean; onToggle: () => void; label: string }): JSX.Element {
  return (
    <button type="button" class={`v-mchip ${on ? 'on' : ''}`} aria-pressed={on} onClick={onToggle}>{label}</button>
  );
}
