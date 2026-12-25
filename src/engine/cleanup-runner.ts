/**
 * Moteur du ménage : dresse la liste (`plan`), puis agit dessus (`act`).
 *
 * Une action détruit : trois choses doivent être vraies à CHAQUE message.
 *  1. Il vient de la liste du plan, et de nulle part ailleurs.
 *  2. Il est relu juste avant d'agir (`recheck`) et passe à nouveau `verdict` :
 *     auteur, salon, dates, épinglé. Un plan peut avoir des heures. L'âge de
 *     cette relecture est contrôlé une dernière fois au moment d'émettre.
 *  3. Son résultat est enregistré avant de passer au suivant.
 *
 * La relecture coûte peu : une page de recherche rend 25 de ses propres
 * messages, donc une lecture pour 25 suppressions. Pour les réactions, une page
 * d'historique (100 messages).
 *
 * Aucun nouvel essai ici : l'attente d'un 429 court et l'arrêt net sont ceux
 * de `DiscordApi`, communs à tout Vespry.
 */
import { SendCancelled, type DiscordApi, type OwnMessagePage, type OwnMessageSearch } from './discord-api';
import type { CleanupStore } from './cleanup-store';
import {
  addSample,
  isId,
  isOlder,
  nextId,
  processedOf,
  sampleOf,
  SEARCH_PAGE,
  snowflakeAt,
  verdict,
  type CleanupChannel,
  type CleanupJob,
  type CleanupStop,
  type CleanupTarget,
  type TargetState,
} from './cleanup-types';
import { ChannelType, DiscordApiError, isStopError, type RawChannel, type RawEmoji, type RawMessage, type Snowflake } from './types';

/** Essais avant de dire que l'index de Discord n'est pas prêt (dix minutes au plus). */
const INDEX_TRIES = 10;
const INDEX_WAIT_SEC = { min: 5, max: 60 };
/** Résultats fantômes sautés avant d'abandonner un salon (la recherche en accepte 9 975, soit 400 requêtes pour rien). */
const MAX_OFFSET = 1_000;
const HISTORY_PAGE = 100;
/** Au-delà, une relecture ne vaut plus : on relit. Moins que la plus courte pause longue du Pacer (8 min). */
const FRESH_MS = 5 * 60_000;
/** Échecs de suite (réseau, 5xx) avant de s'arrêter. */
const MAX_FAILURES = 3;
/** Refus dans un même salon avant d'abandonner ce salon. */
const MAX_REFUSALS = 3;
/** Refus qui valent pour tout le salon : accès perdu, fil archivé ou verrouillé, type de salon. */
const CHANNEL_WIDE_CODES: ReadonlySet<number> = new Set([50001, 50003, 50024, 50083, 160005]);
/** Catégorie, annuaire, forum, galerie : pas de messages propres. */
const NO_MESSAGE_TYPES: ReadonlySet<number> = new Set([4, 14, 15, 16]);
const UNKNOWN_CHANNEL = 10003;
/** Une ligne de journal toutes les dix pages. */
const LOG_EVERY_PAGES = 10;

export type CleanupLogEvent =
  | { type: 'search-start' }
  | { type: 'search-page'; found: number; seen: number }
  | { type: 'index-wait'; seconds: number }
  | { type: 'channel-closed'; channel: string }
  | { type: 'planned'; found: number; skipped: number }
  | { type: 'act-start'; count: number }
  | { type: 'progress'; processed: number; total: number; done: number; refused: number; failed: number }
  | { type: 'finished' };

export interface CleanupRunnerOptions {
  signal: AbortSignal;
  /** Ajoute leurs fils à des salons (retrait de réactions sur tout un serveur). */
  withThreads(channels: RawChannel[]): Promise<RawChannel[]>;
  onLog(e: CleanupLogEvent): void;
  onChange(): void;
}

/** Arrêt décidé par le ménage lui-même, reprenable. */
class CleanupHalt extends Error {
  constructor(readonly stop: CleanupStop) {
    super(`ménage arrêté : ${stop}`);
  }
}

/** Panne propre à un salon ou à un message : ni arrêt net, ni erreur de programme. */
function isLocal(e: unknown): e is DiscordApiError {
  return e instanceof DiscordApiError && !isStopError(e);
}
const isClosed = (e: unknown): boolean => isLocal(e) && (e.kind === 'forbidden' || e.kind === 'not_found');

export class CleanupRunner {
  /** Messages relus il y a peu, par id, avec l'heure de leur lecture. */
  private readonly fresh = new Map<Snowflake, { m: RawMessage; at: number }>();
  private readonly threads = new Map<Snowflake, CleanupChannel>();
  /** Noms des salons du serveur, lus une fois quand la recherche porte sur tout le serveur. */
  private guildNames: Map<Snowflake, string> | null = null;

  constructor(
    private readonly api: DiscordApi,
    private readonly store: CleanupStore,
    private readonly job: CleanupJob,
    private readonly opts: CleanupRunnerOptions,
  ) {}

  /** Exécute ou reprend la phase en cours. L'issue est dans `job.status` et `job.stop`. */
  async execute(): Promise<void> {
    const { job, opts } = this;
    try {
      if (this.api.userId !== job.accountId) throw new CleanupHalt('account');
      if (job.phase === 'plan') await this.plan();
      else await this.act();
    } catch (e) {
      // Pause ou effacement demandé : celui qui l'a demandé a déjà posé l'état.
      if (opts.signal.aborted) return;
      const stop = e instanceof CleanupHalt ? e.stop
        : isStopError(e) ? e.kind as CleanupStop
          : e instanceof DiscordApiError ? 'errors' : null;
      if (stop === null) throw e;
      job.status = 'paused';
      job.stop = stop;
      await this.store.commit(job);
      opts.onChange();
    }
  }

  private async save(targets: CleanupTarget[] = []): Promise<void> {
    // Effacé pendant ce temps : ne rien faire de plus.
    if (!await this.store.commit(this.job, targets)) throw new CleanupHalt('user');
    this.opts.onChange();
  }

  private channel(id: Snowflake): CleanupChannel | undefined {
    const { scope, walk } = this.job;
    const known = scope.channels === 'all' ? walk : scope.channels;
    return known?.find((c) => c.id === id) ?? this.threads.get(id);
  }

  private channelName(id: Snowflake): string | null {
    return this.channel(id)?.name ?? this.guildNames?.get(id) ?? null;
  }

  /**
   * Sur tout un serveur, la recherche ne nomme que les fils. Sans la liste des
   * salons, l'aperçu ne pourrait pas dire d'où vient chaque message.
   */
  private async loadNames(messages: readonly RawMessage[]): Promise<void> {
    const { scope } = this.job;
    if (this.guildNames || scope.kind !== 'guild' || scope.channels !== 'all') return;
    if (messages.every((m) => this.channel(m.channel_id))) return;
    this.guildNames = new Map();
    try {
      const channels = await this.api.getGuildChannels(scope.guildId);
      if (Array.isArray(channels)) for (const c of channels) if (c.name) this.guildNames.set(c.id, c.name);
    } catch (e) {
      // Un nom manquant n'empêche pas de chercher ; un arrêt net, si.
      if (!isLocal(e)) throw e;
    }
  }

  // --- 1. Plan (lecture seule) ---

  private async plan(): Promise<void> {
    const { job, opts } = this;
    opts.onLog({ type: 'search-start' });
    if (job.action === 'unreact') await this.planReactions();
    else if (job.messageIds) await this.planPicked(job.messageIds);
    else await this.planMessages();
    // Pause demandée pendant la dernière page : elle gagne sur « prêt ».
    opts.signal.throwIfAborted();
    job.status = 'planned';
    await this.save();
    const skipped = Object.values(job.counts.skipped).reduce((a, b) => a + b, 0);
    opts.onLog({ type: 'planned', found: job.counts.found, skipped });
  }

  /**
   * Messages cochés à la main : lus dans l'historique du salon, une page
   * servant à tous ceux qu'elle couvre. Un message coché absent de sa page est
   * écarté et compté, jamais supposé.
   */
  private async planPicked(messageIds: readonly Snowflake[]): Promise<void> {
    const { job, opts } = this;
    const channelId = (job.scope.channels as CleanupChannel[])[0]?.id as Snowflake;
    const { scan } = job;
    let left = [...new Set(messageIds)]
      .filter((id) => scan.before === null || isOlder(id, scan.before))
      .sort((a, b) => (isOlder(a, b) ? 1 : -1));
    for (let pages = 1; left.length > 0; pages += 1) {
      const newest = left[0] as Snowflake;
      let page: RawMessage[] = [];
      try {
        page = await this.api.getMessages(channelId, nextId(newest), opts.signal);
      } catch (e) {
        if (!isClosed(e)) throw e;
        this.closed(channelId);
      }
      if (page.length === 0) job.incomplete = true;
      const byId = new Map(page.filter((m) => isId(m?.id)).map((m) => [m.id, m]));
      // Page vide ou salon fermé : rien de plus ancien n'est lisible.
      const oldest = [...byId.keys()].reduce<Snowflake | null>((a, id) => (a === null || isOlder(id, a) ? id : a), null);
      const covered = (id: Snowflake): boolean => oldest === null || id === newest || !isOlder(id, oldest);
      const now = left.filter(covered);
      const targets = now.flatMap((id) => {
        const m = byId.get(id);
        if (m) return this.retain(m) ?? [];
        job.counts.skipped.unreadable += 1;
        return [];
      });
      left = left.filter((id) => !covered(id));
      scan.before = now.at(-1) as Snowflake;
      await this.recordPage(targets, now.length, pages);
    }
  }

  private query(channelId: Snowflake | undefined, maxId: Snowflake | null): OwnMessageSearch {
    const { scope, filters, accountId } = this.job;
    const { afterMs, beforeMs, keyword } = filters;
    const upper = maxId ?? (beforeMs === undefined ? null : snowflakeAt(beforeMs + 1));
    return {
      authorId: accountId,
      guildId: scope.kind === 'guild' ? scope.guildId : null,
      ...(channelId !== undefined && { channelId }),
      ...(upper !== null && { maxId: upper }),
      // `min_id` est exclu du résultat, d'où la milliseconde d'avant.
      ...(afterMs !== undefined && { minId: snowflakeAt(afterMs - 1) }),
      ...(keyword !== undefined && { content: keyword.trim() }),
      // Un seul `has` par requête ; l'autre filtre est appliqué par `verdict`.
      ...(filters.hasAttachment ? { has: 'file' as const } : filters.hasLink ? { has: 'link' as const } : {}),
    };
  }

  private async planMessages(): Promise<void> {
    const { job } = this;
    const { channels } = job.scope;
    const segments = channels === 'all' ? [undefined] : channels.map((c) => c.id);
    let pages = 0;
    for (; job.scan.segment < segments.length; this.nextSegment()) {
      const channelId = segments[job.scan.segment];
      for (;;) {
        const { scan } = job;
        let page: Extract<OwnMessagePage, { ready: true }>;
        try {
          page = await this.search({ ...this.query(channelId, scan.before), offset: scan.offset });
        } catch (e) {
          if (!isClosed(e)) throw e;
          this.closed(channelId);
          break;
        }
        if (page.partial) job.incomplete = true;
        for (const th of page.threads) if (th.name) this.threads.set(th.id, { id: th.id, name: th.name, type: th.type });
        // `max_id` borne déjà ; ce filtre garantit que la recherche avance toujours.
        const older = page.messages
          .filter((m) => isId(m?.id) && (scan.before === null || isOlder(m.id, scan.before)))
          .sort((a, b) => (isOlder(a.id, b.id) ? 1 : -1));
        const last = older.at(-1);
        if (!last) {
          // Page vide alors qu'il reste des résultats : l'index cite des
          // messages disparus ou invisibles. On saute par-dessus.
          if (page.total <= scan.offset + SEARCH_PAGE) break;
          if (scan.offset >= MAX_OFFSET) {
            job.incomplete = true;
            break;
          }
          scan.offset += SEARCH_PAGE;
          await this.save();
          continue;
        }
        // Une page pleine se vérifie toujours : le total est faux quand l'index bouge.
        const finished = scan.offset === 0 && page.hits < SEARCH_PAGE && page.total <= page.hits;
        await this.loadNames(older);
        const targets = older.flatMap((m) => this.retain(m) ?? []);
        scan.before = last.id;
        scan.offset = 0;
        await this.recordPage(targets, older.length, ++pages);
        if (finished) break;
      }
    }
  }

  /** La recherche ne rend pas les réactions : il faut lire l'historique. */
  private async planReactions(): Promise<void> {
    const { job, opts } = this;
    const walk = (job.walk ??= await this.reactionChannels());
    await this.save();
    const { afterMs, beforeMs } = job.filters;
    let pages = 0;
    for (; job.scan.segment < walk.length; this.nextSegment()) {
      const channel = walk[job.scan.segment] as CleanupChannel;
      for (;;) {
        const { scan } = job;
        const before = scan.before ?? (beforeMs === undefined ? undefined : snowflakeAt(beforeMs + 1));
        let batch: RawMessage[];
        try {
          batch = await this.api.getMessages(channel.id, before, opts.signal);
        } catch (e) {
          if (!isClosed(e)) throw e;
          this.closed(channel.id);
          break;
        }
        const last = batch.filter((m) => isId(m?.id) && (scan.before === null || isOlder(m.id, scan.before))).at(-1);
        if (!last) break;
        const targets = batch.flatMap((m) => this.retainReactions(m));
        scan.before = last.id;
        await this.recordPage(targets, batch.length, ++pages);
        if (batch.length < HISTORY_PAGE) break;
        if (afterMs !== undefined && isOlder(last.id, snowflakeAt(afterMs))) break;
      }
    }
  }

  private async reactionChannels(): Promise<CleanupChannel[]> {
    const { scope } = this.job;
    const channels: CleanupChannel[] = scope.kind === 'guild' && scope.channels === 'all'
      ? (await this.opts.withThreads(await this.api.getGuildChannels(scope.guildId)))
        .map((c) => ({ id: c.id, name: c.name ?? c.id, type: c.type }))
      : scope.channels as CleanupChannel[];
    return channels.filter((c) => !NO_MESSAGE_TYPES.has(c.type));
  }

  private nextSegment(): void {
    const { scan } = this.job;
    scan.segment += 1;
    scan.before = null;
    scan.offset = 0;
  }

  /** Salon illisible : la liste sera incomplète, et on le dit. */
  private closed(channelId: Snowflake | undefined): void {
    this.job.incomplete = true;
    if (channelId !== undefined) {
      this.opts.onLog({ type: 'channel-closed', channel: this.channelName(channelId) ?? channelId });
    }
  }

  /** Recherche, en attendant que l'index soit prêt. Borné. */
  private async search(q: OwnMessageSearch): Promise<Extract<OwnMessagePage, { ready: true }>> {
    for (let attempt = 1; ; attempt += 1) {
      const page = await this.api.searchOwnMessages(q, this.opts.signal);
      if (page.ready) return page;
      if (attempt >= INDEX_TRIES) throw new CleanupHalt('index');
      const seconds = Math.min(INDEX_WAIT_SEC.max, Math.max(INDEX_WAIT_SEC.min, Math.ceil(page.retryAfterSec)));
      this.opts.onLog({ type: 'index-wait', seconds });
      this.api.holdFor(seconds);
    }
  }

  private target(m: RawMessage, emoji?: RawEmoji): CleanupTarget {
    const { job } = this;
    const seq = job.counts.found;
    job.counts.found += 1;
    if (!job.foundIn.some((c) => c.id === m.channel_id)) {
      // Salon que la recherche ne nomme pas : traité comme un fil, donc copié tel quel.
      job.foundIn.push(this.channel(m.channel_id) ?? {
        id: m.channel_id, name: this.channelName(m.channel_id) ?? m.channel_id, type: ChannelType.PUBLIC_THREAD,
      });
    }
    addSample(job.sample, sampleOf(m, this.channelName(m.channel_id), emoji));
    return {
      jobId: job.id,
      seq,
      channelId: m.channel_id,
      messageId: m.id,
      authorId: m.author.id,
      timestampMs: Date.parse(m.timestamp),
      ...(emoji && { emoji: { id: emoji.id, name: emoji.name } }),
      state: 'pending',
    };
  }

  private retain(m: RawMessage): CleanupTarget | null {
    const why = verdict(this.job, m);
    if (why === null) return this.target(m);
    this.job.counts.skipped[why] += 1;
    return null;
  }

  private retainReactions(m: RawMessage): CleanupTarget[] {
    const { skipped } = this.job.counts;
    const mine = (m.reactions ?? []).filter((r) => r.me === true || r.me_burst === true);
    if (mine.length === 0) return [];
    const why = verdict(this.job, m);
    if (why !== null) {
      skipped[why] += mine.length;
      return [];
    }
    return mine.flatMap((r) => {
      if (r.me_burst) skipped['super-reaction'] += 1;
      if (!r.me) return [];
      if (r.emoji?.name) return this.target(m, r.emoji);
      skipped.unreadable += 1;
      return [];
    });
  }

  private async recordPage(targets: CleanupTarget[], seen: number, pages: number): Promise<void> {
    const { job } = this;
    job.seen += seen;
    if (targets.length > 0) job.pages += 1;
    await this.save(targets);
    if (pages % LOG_EVERY_PAGES === 0) {
      this.opts.onLog({ type: 'search-page', found: job.counts.found, seen: job.seen });
    }
  }

  // --- 2. Action ---

  private async act(): Promise<void> {
    const { job, opts, store } = this;
    const { counts } = job;
    const logEvery = Math.max(1, Math.floor(counts.found / 20));
    const refusals = new Map<Snowflake, number>();
    /** Échecs de suite, remis en attente si on finit par s'arrêter. */
    let failures: CleanupTarget[] = [];
    opts.onLog({ type: 'act-start', count: counts.found - processedOf(counts) });

    for (;;) {
      opts.signal.throwIfAborted();
      const target = await store.nextPending(job.id);
      if (!target) break;
      let closeChannel = false;
      try {
        await this.settle(target, ...await this.apply(target));
        failures = [];
      } catch (e) {
        if (!isLocal(e)) throw e;
        if (e.kind === 'not_found') {
          await this.settle(target, 'gone');
          failures = [];
          // Salon supprimé : ses messages sont partis avec lui.
          if (e.code === UNKNOWN_CHANNEL) await this.settleChannel(target.channelId, 'gone');
        } else if (e.kind === 'forbidden') {
          await this.settle(target, 'refused', e.message);
          failures = [];
          const n = (refusals.get(target.channelId) ?? 0) + 1;
          refusals.set(target.channelId, n);
          closeChannel = n >= MAX_REFUSALS || (e.code !== null && CHANNEL_WIDE_CODES.has(e.code));
        } else {
          await this.settle(target, 'failed', e.message);
          failures.push(target);
          if (failures.length >= MAX_FAILURES) {
            // Panne générale : ces messages n'y sont pour rien. Les refaire est
            // sans danger, ils seront relus d'abord.
            counts.failed -= failures.length;
            await this.save(failures.map(({ note: _note, ...t }) => ({ ...t, state: 'pending' as const })));
            throw new CleanupHalt('errors');
          }
        }
      }
      if (closeChannel) await this.settleChannel(target.channelId, 'refused');
      const processed = processedOf(counts);
      if (processed % logEvery === 0 || processed >= counts.found) {
        opts.onLog({
          type: 'progress', processed, total: counts.found,
          done: counts.done, refused: counts.refused, failed: counts.failed,
        });
      }
    }
    job.status = counts.refused + counts.failed > 0 ? 'partial' : 'completed';
    await this.save();
    opts.onLog({ type: 'finished' });
  }

  /** Traite un message et rend son résultat. Une panne de Discord remonte à `act`. */
  private async apply(t: CleanupTarget): Promise<[state: TargetState, note?: string]> {
    // Une pause du Pacer (jusqu'à une heure) peut tomber entre la relecture et
    // l'envoi : rien ne part alors, et on relit.
    for (;;) {
      try {
        return await this.applyOnce(t);
      } catch (e) {
        if (!(e instanceof SendCancelled)) throw e;
      }
    }
  }

  private async applyOnce(t: CleanupTarget): Promise<[state: TargetState, note?: string]> {
    const { job, api, opts: { signal } } = this;
    const m = await this.recheck(t);
    const stillFresh = (): boolean => this.known(t.messageId) !== null;
    if (m === null) return ['gone'];
    // Déjà réécrit avant un plantage : ne pas l'envoyer une seconde fois.
    if (job.action === 'edit' && m.author?.id === job.accountId && m.content === job.replacement) return ['done'];
    const why = m.channel_id === t.channelId ? verdict(job, m) : 'elsewhere';
    if (why !== null) return ['spared', why];
    signal.throwIfAborted();
    if (job.action === 'delete') await api.deleteOwnMessage(t.channelId, t.messageId, signal, stillFresh);
    else if (job.action === 'edit') {
      await api.editOwnMessage(t.channelId, t.messageId, job.replacement as string, signal, stillFresh);
    } else {
      const { emoji } = t;
      if (!emoji) return ['spared', 'unreadable'];
      const still = m.reactions?.some((r) => r.me === true && r.emoji.id === emoji.id
        && (emoji.id !== null || r.emoji.name === emoji.name));
      if (!still) return ['gone'];
      await api.removeOwnReaction(t.channelId, t.messageId, emoji, signal, stillFresh);
    }
    return ['done'];
  }

  private async settle(target: CleanupTarget, state: TargetState, note?: string): Promise<void> {
    if (state === 'pending') return;
    this.job.counts[state] += 1;
    await this.save([{ ...target, state, ...(note !== undefined && { note }) }]);
  }

  /** Salon fermé en cours de route : le reste de ses messages est classé d'office, sans rien envoyer. */
  private async settleChannel(channelId: Snowflake, state: 'refused' | 'gone'): Promise<void> {
    const rest = await this.store.pendingIn(this.job.id, channelId);
    this.job.counts[state] += rest.length;
    await this.save(rest.map((t) => ({ ...t, state, note: 'channel-closed' })));
    this.opts.onLog({ type: 'channel-closed', channel: this.channelName(channelId) ?? channelId });
  }

  /**
   * Le message tel qu'il est maintenant, ou null s'il a disparu.
   *
   * La recherche d'abord (25 messages d'un coup). Si elle ne le cite pas, cela
   * ne prouve rien (index en retard, texte modifié) : l'historique du salon
   * tranche. Pour une réaction, l'historique seul : la recherche ne les rend pas.
   *
   * Historique vide : Discord répond ainsi quand on n'a plus le droit de le
   * lire. Le message existe peut-être encore, donc `refused`, jamais « disparu ».
   */
  private async recheck(t: CleanupTarget): Promise<RawMessage | null> {
    const known = this.known(t.messageId);
    if (known) return known;
    this.fresh.clear();
    const { signal } = this.opts;
    const from = nextId(t.messageId);
    if (this.job.action !== 'unreact') {
      try {
        const channelId = this.job.scope.channels === 'all' ? undefined : t.channelId;
        const page = await this.api.searchOwnMessages(this.query(channelId, from), signal);
        if (page.ready) this.remember(page.messages);
      } catch (e) {
        if (!isLocal(e)) throw e;
      }
    }
    if (!this.fresh.has(t.messageId)) {
      const page = await this.api.getMessages(t.channelId, from, signal);
      if (page.length === 0) throw new DiscordApiError('forbidden', 200, 'Historique du salon vide ou illisible');
      this.remember(page);
    }
    return this.fresh.get(t.messageId)?.m ?? null;
  }

  /** Le message s'il a été relu il y a moins de `FRESH_MS`. */
  private known(id: Snowflake): RawMessage | null {
    const read = this.fresh.get(id);
    return read && Date.now() - read.at <= FRESH_MS ? read.m : null;
  }

  private remember(messages: RawMessage[]): void {
    const at = Date.now();
    for (const m of messages) if (isId(m?.id)) this.fresh.set(m.id, { m, at });
  }
}
