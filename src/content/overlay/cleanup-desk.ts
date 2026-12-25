/**
 * Guichet des ménages : reçoit les commandes des vues, tient la liste et son
 * état, et exécute UN ménage à la fois quand le contrôleur lui donne la main
 * (`VespryController.drain`, partagé avec les exports).
 *
 * Un seul objet `CleanupJob` en mémoire par ménage : le guichet et le moteur
 * modifient le même, et chaque écriture en base l'enregistre en entier.
 */
import { recordEvent } from '../../diagnostics';
import { t } from '../../ui/i18n';
import type { DiscordApi } from '../../engine/discord-api';
import { CleanupRunner, type CleanupLogEvent } from '../../engine/cleanup-runner';
import { CleanupStore } from '../../engine/cleanup-store';
import {
  estimateMs,
  requestError,
  stopKey,
  zeroCounts,
  type CleanupAction,
  type CleanupChannel,
  type CleanupError,
  type CleanupJob,
  type CleanupRequest,
  type CleanupScope,
  type CleanupView,
} from '../../engine/cleanup-types';
import type { Pacer, PaceWait } from '../../engine/pacer';
import type { CleanupCommand, CommandResponse } from '../../messaging';
import type { RawChannel } from '../../engine/types';
import { journal, pushLog } from './journal';

export interface CleanupDeskDeps {
  store?: CleanupStore;
  pacer: Pacer;
  /** Client de la session vérifiée, déjà lié à son compte. */
  session(): DiscordApi | null;
  /** Un export tient-il la main ? */
  exporting(): boolean;
  /** Geste explicite de l'utilisateur : lève le verrou d'arrêt. */
  clearHalt(): void;
  /** Une tâche attend : relance la boucle du contrôleur. */
  wake(): void;
  notify(): void;
  withThreads(api: DiscordApi, channels: RawChannel[], signal: AbortSignal): Promise<RawChannel[]>;
}

function startLine(action: CleanupAction, count: number): string {
  switch (action) {
    case 'delete': return journal('log.cleanup_delete', { count });
    case 'edit': return journal('log.cleanup_edit', { count });
    case 'unreact': return journal('log.cleanup_unreact', { count });
  }
}

function formatLog(job: CleanupJob, e: CleanupLogEvent): string {
  switch (e.type) {
    case 'search-start': return journal('log.cleanup_search');
    case 'search-page': return journal('log.cleanup_search_page', { found: e.found, seen: e.seen });
    case 'index-wait': return journal('log.cleanup_index_wait', { seconds: e.seconds });
    case 'channel-closed': return journal('log.cleanup_channel_closed', { channel: e.channel });
    case 'planned': return journal('log.cleanup_planned', { found: e.found, skipped: e.skipped });
    case 'act-start': return startLine(job.action, e.count);
    case 'progress': return journal('log.cleanup_progress', {
      processed: e.processed, total: e.total, done: e.done, refused: e.refused, failed: e.failed,
    });
    case 'finished': {
      const { done, gone, spared, refused, failed } = job.counts;
      return job.status === 'partial'
        ? journal('log.cleanup_finished_errors', { done, gone, spared, refused, failed })
        : journal('log.cleanup_finished', { done, gone, spared });
    }
  }
}

const copyChannels = (channels: CleanupChannel[]): CleanupChannel[] =>
  [...new Map(channels.map((c) => [c.id, { id: c.id, name: String(c.name ?? c.id), type: Number(c.type) }])).values()];

function copyScope(s: CleanupScope): CleanupScope {
  if (s.kind === 'dm') return { kind: 'dm', channels: copyChannels(s.channels) };
  return {
    kind: 'guild', guildId: s.guildId, guildName: s.guildName,
    channels: s.channels === 'all' ? 'all' : copyChannels(s.channels),
  };
}

export class CleanupDesk {
  private readonly store: CleanupStore;
  private jobs: CleanupJob[] = [];
  private readonly logs = new Map<string, string[]>();
  private active: { id: string; abort: AbortController } | null = null;
  private paceWait: PaceWait | null = null;

  constructor(private readonly deps: CleanupDeskDeps) {
    this.store = deps.store ?? new CleanupStore();
    this.store.onWiped = () => {
      this.active?.abort.abort();
      this.jobs = [];
      this.logs.clear();
      deps.notify();
    };
  }

  /** Un ménage occupe-t-il la main ? */
  get busy(): boolean {
    return this.active !== null;
  }

  /**
   * Relit les ménages enregistrés. Ce qui était en cours attend un clic : après
   * un redémarrage, parfois des jours plus tard, une suppression ne repart
   * jamais seule. Une base illisible n'empêche pas les exports.
   */
  async init(): Promise<void> {
    try {
      await this.store.init();
      this.jobs = await this.store.listJobs();
      for (const job of this.jobs) {
        const wasActive = job.status === 'planning' || job.status === 'running';
        const wouldResume = job.status === 'paused' && (job.stop === 'no-tab' || job.stop === 'no-client');
        if (!wasActive && !wouldResume) continue;
        job.status = 'paused';
        job.stop = 'interrupted';
        await this.store.commit(job);
        this.logStop(job);
      }
    } catch (e) {
      recordEvent('error', `cleanup init failed: ${String(e)}`);
    }
  }

  views(): CleanupView[] {
    const mode = this.deps.pacer.currentMode;
    return this.jobs.map((job): CleanupView => {
      const {
        accountId: _account, scan: _scan, walk: _walk, pages: _pages, updatedAt: _updated, messageIds, ...shown
      } = job;
      const wants = job.status === 'planning' || job.status === 'running';
      const active = this.active?.id === job.id;
      return {
        ...shown,
        ...(messageIds && { picked: messageIds.length }),
        estimatedMs: job.phase === 'run' || job.status === 'planned' ? estimateMs(job, mode) : null,
        waiting: !wants ? null : active ? this.paceWait : this.deps.exporting() ? 'export' : null,
        log: this.logOf(job.id),
      };
    });
  }

  // --- commandes ---

  /** Point d'entrée commun aux deux hôtes (offscreen Chrome, event page Firefox). */
  async exec(command: CleanupCommand): Promise<CommandResponse> {
    if (command.cmd === 'cleanup-plan') {
      const r = await this.plan(command.request);
      return 'id' in r ? { ok: true, cleanupId: r.id } : { ok: false, cleanupError: r.error };
    }
    const act = {
      'cleanup-start': () => this.start(command.id),
      'cleanup-pause': () => this.pause(command.id),
      'cleanup-resume': () => this.resume(command.id),
      'cleanup-delete': () => this.remove(command.id),
    }[command.cmd];
    const cleanupError = await act();
    return cleanupError ? { ok: false, cleanupError } : { ok: true };
  }

  /** Crée un ménage et lance la recherche. Ne touche à aucun message. */
  async plan(req: CleanupRequest): Promise<{ id: string } | { error: CleanupError }> {
    const error = requestError(req);
    if (error) return { error };
    const accountId = this.deps.session()?.userId;
    if (!accountId) return { error: 'no-session' };
    const { afterMs, beforeMs, keyword, hasAttachment, hasLink, keepPinned } = req.filters;
    const now = Date.now();
    const job: CleanupJob = {
      id: `cleanup_${now}_${Math.random().toString(36).slice(2, 8)}`,
      accountId,
      action: req.action,
      scope: copyScope(req.scope),
      filters: {
        ...(afterMs !== undefined && { afterMs }),
        ...(beforeMs !== undefined && { beforeMs }),
        ...(keyword !== undefined && { keyword: keyword.trim() }),
        ...(hasAttachment && { hasAttachment }),
        ...(hasLink && { hasLink }),
        keepPinned: keepPinned !== false,
      },
      // Discord retire les espaces des bords : sans ça, un message déjà
      // réécrit ne serait jamais reconnu comme tel à la reprise.
      ...(req.replacement !== undefined && { replacement: req.replacement.trim() }),
      ...(req.messageIds && { messageIds: [...new Set(req.messageIds)] }),
      status: 'planning',
      phase: 'plan',
      scan: { segment: 0, before: null, offset: 0 },
      counts: zeroCounts(),
      seen: 0,
      pages: 0,
      foundIn: [],
      sample: [],
      incomplete: false,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await this.store.init();
      await this.store.createJob(job);
    } catch (e) {
      recordEvent('error', `cleanup createJob failed: ${String(e)}`);
      return { error: 'storage' };
    }
    this.jobs.push(job);
    this.launch(job);
    return { id: job.id };
  }

  /** Lance l'action sur la liste du plan. */
  start(id: string): Promise<CleanupError | null> {
    return this.change(id, (job) => {
      if (job.status !== 'planned') return 'state';
      if (!this.owns(job)) return 'account';
      job.phase = 'run';
      job.status = 'running';
      return null;
    }, (job) => this.launch(job));
  }

  /** Met en pause. La requête déjà partie va à son terme et son résultat est enregistré. */
  pause(id: string): Promise<CleanupError | null> {
    return this.change(id, (job) => {
      if (job.status !== 'planning' && job.status !== 'running') return 'state';
      job.status = 'paused';
      job.stop = 'user';
      if (this.active?.id === id) this.active.abort.abort();
      return null;
    }, (job) => pushLog(this.logOf(job.id), journal('log.cleanup_paused')));
  }

  /** Reprend où il en était. Comme pour un export, ce geste lève le verrou d'arrêt. */
  resume(id: string): Promise<CleanupError | null> {
    return this.change(id, (job) => {
      if (job.status !== 'paused') return 'state';
      if (!this.owns(job)) return this.deps.session() ? 'account' : 'no-session';
      this.wakeUp(job);
      return null;
    }, (job) => {
      this.deps.clearHalt();
      pushLog(this.logOf(job.id), journal('log.cleanup_resumed'));
      this.launch(job);
    });
  }

  /** Arrête et oublie un ménage. Ce qui a été supprimé le reste. */
  async remove(id: string): Promise<CleanupError | null> {
    if (!this.jobs.some((j) => j.id === id)) return 'not-found';
    if (this.active?.id === id) this.active.abort.abort();
    this.jobs = this.jobs.filter((j) => j.id !== id);
    this.logs.delete(id);
    try {
      await this.store.init();
      await this.store.deleteJob(id);
    } catch (e) {
      recordEvent('error', `cleanup deleteJob failed: ${String(e)}`);
      return 'storage';
    } finally {
      this.deps.notify();
    }
    return null;
  }

  /** Un onglet Discord est prêt : reprend ce qui n'attendait que lui. */
  async onTabReady(): Promise<void> {
    for (const job of this.jobs) {
      if (job.status !== 'paused' || (job.stop !== 'no-tab' && job.stop !== 'no-client') || !this.owns(job)) continue;
      await this.change(job.id, () => {
        this.wakeUp(job);
        return null;
      }, () => pushLog(this.logOf(job.id), journal('log.tab_reopened')));
    }
  }

  // --- exécution (appelée par la boucle du contrôleur) ---

  next(): CleanupJob | undefined {
    return this.jobs.find((j) => j.status === 'planning' || j.status === 'running');
  }

  async run(job: CleanupJob): Promise<void> {
    const api = this.deps.session();
    if (!api) return this.fail(job, 'no-session');
    const abort = new AbortController();
    this.active = { id: job.id, abort };
    const stopListening = this.deps.pacer.subscribeWait((waiting) => {
      this.paceWait = waiting;
      this.deps.notify();
    });
    const runner = new CleanupRunner(api, this.store, job, {
      signal: abort.signal,
      withThreads: (channels) => this.deps.withThreads(api, channels, abort.signal),
      onLog: (e) => {
        if (abort.signal.aborted) return;
        pushLog(this.logOf(job.id), formatLog(job, e));
        this.deps.notify();
      },
      onChange: () => this.deps.notify(),
    });
    try {
      await runner.execute();
      if (abort.signal.aborted) return;
      // Le moteur a rendu la main sans conclure : ne jamais reboucler dessus.
      if (job.status === 'planning' || job.status === 'running') await this.fail(job, 'sans issue');
      else if (job.status === 'paused') this.logStop(job);
    } catch (e) {
      if (!abort.signal.aborted) await this.fail(job, e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e));
    } finally {
      stopListening();
      this.active = null;
      this.paceWait = null;
      this.deps.notify();
    }
  }

  /** Panne imprévue (base, bogue) : pause, à partir du dernier état enregistré. */
  private async fail(job: CleanupJob, detail: string): Promise<void> {
    recordEvent('error', `cleanup(${job.id}): ${detail}`);
    try {
      const saved = (await this.store.listJobs()).find((j) => j.id === job.id);
      if (saved) Object.assign(job, saved);
    } catch {
      /* base illisible : on garde l'état en mémoire */
    }
    job.status = 'paused';
    job.stop = 'errors';
    this.logStop(job);
    await this.store.commit(job).catch(() => false);
  }

  // --- aides ---

  private owns(job: CleanupJob): boolean {
    return this.deps.session()?.userId === job.accountId;
  }

  private wakeUp(job: CleanupJob): void {
    job.status = job.phase === 'plan' ? 'planning' : 'running';
    delete job.stop;
  }

  /** Modifie l'état d'un ménage, l'enregistre, puis prévient. */
  private async change(
    id: string, mutate: (job: CleanupJob) => CleanupError | null, then: (job: CleanupJob) => void,
  ): Promise<CleanupError | null> {
    const job = this.jobs.find((j) => j.id === id);
    if (!job) return 'not-found';
    const before = { status: job.status, phase: job.phase, stop: job.stop };
    const error = mutate(job);
    if (error) return error;
    try {
      await this.store.commit(job);
    } catch (e) {
      recordEvent('error', `cleanup commit failed: ${String(e)}`);
      // Rien ne démarre sans être enregistré. Une pause, elle, vaut toujours.
      if (job.status !== 'paused') {
        job.status = before.status;
        job.phase = before.phase;
        if (before.stop) job.stop = before.stop;
        return 'storage';
      }
    }
    then(job);
    this.deps.notify();
    return null;
  }

  private launch(job: CleanupJob): void {
    if (this.deps.exporting()) pushLog(this.logOf(job.id), journal('log.cleanup_waits'));
    this.deps.notify();
    this.deps.wake();
  }

  private logOf(id: string): string[] {
    let log = this.logs.get(id);
    if (!log) this.logs.set(id, log = []);
    return log;
  }

  private logStop(job: CleanupJob): void {
    if (job.stop) pushLog(this.logOf(job.id), journal('log.stopped', { reason: t(stopKey(job.stop)) }));
  }
}
