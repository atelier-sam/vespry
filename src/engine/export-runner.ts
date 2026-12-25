/**
 * Orchestrateur d'export — checkpoint-natif.
 *
 * Pour chaque salon : pagination par 100, écriture immédiate de chaque lot
 * dans IndexedDB (messages + curseur), médias téléchargés au fil de l'eau.
 * Tout est resumable : `run()` reprend chaque salon à son curseur.
 *
 * Tourne dans le document offscreen (contexte persistant), jamais dans le
 * service worker.
 */
import type { DiscordApi } from './discord-api';
import type { CheckpointStore } from './checkpoint-store';
import { isMediaOnly, messageMatchesZones, SERVER_ASSETS } from './checkpoint-types';
import { loadCoverage, type CoverageScope } from './coverage';
import type {
  AssetKind,
  ChannelProgress,
  ExportOptions,
  ExportRun,
  RunStatus,
  SelectionZone,
  StoredAsset,
  StoredMessage,
  ZoneMode,
} from './checkpoint-types';
import {
  ChannelType,
  DiscordApiError,
  isStopError,
  stopMessage,
  type StopKind,
  type RawChannel,
  type RawMessage,
  type Snowflake,
} from './types';
import { collectAssets, type AssetDescriptor } from './media';
import { recordEvent } from '../diagnostics';
import { watchMessageSchema } from './schema-watch';
import { clampParallel } from './perf-profile';

/**
 * Sécurise la concurrence salons : non-numérique / NaN / ≤ 1 → 1, ≥ 3 → 3,
 * sinon 2. Délègue à `perf-profile.clampParallel` pour la borne supérieure
 * (rate-limit Discord = max 3).
 */
function clampChannelConcurrency(n: number): 1 | 2 | 3 {
  return clampParallel(n);
}

/** Au-delà de ce ratio d'occupation IndexedDB, on met le run en pause. */
const QUOTA_PAUSE_RATIO = 0.9;
const MEDIA_CONCURRENCY = 6;
// Huit pages de 100 messages au plus, même pour un serveur de 1 000 salons.
const MAX_FIRST_PAGES = 8;

function canRetryMedia(asset: AssetDescriptor): boolean {
  return asset.kind !== 'avatar' && asset.kind !== 'emoji' && !asset.assetId.startsWith('sticker_');
}

// Même borne et même attente des écritures en vol pour un lot et pour
// les médias dont le message a déjà été dépassé par le curseur.
async function processMedia<T>(
  remaining: IterableIterator<T>, size: number, visit: (asset: T) => Promise<void>,
): Promise<void> {
  const workers = Array.from({ length: Math.min(size, MEDIA_CONCURRENCY) }, async () => {
    for (const asset of remaining) await visit(asset);
  });
  for (const result of await Promise.allSettled(workers)) {
    if (result.status === 'rejected') throw result.reason;
  }
}

export interface ProgressSnapshot {
  runId: string;
  status: RunStatus;
  channelsTotal: number;
  channelsDone: number;
  currentChannel: string | null;
  messagesTotal: number;
  /**
   * Total estimé de messages, issu du pré-vol ou d'une recherche au
   * démarrage. `null` si aucun résultat n'est disponible, par exemple pour
   * une petite sélection — l'UI utilise alors `channelsDone/channelsTotal`.
   *
   * Permet une barre de progression FLUIDE qui ne saute plus de 0 à 80 %
   * en avalant des petits salons puis stagne sur le gros — le rapport
   * `messagesTotal / estimatedMessagesTotal` reste à peu près linéaire dans
   * le temps. Plafond Discord : 8000 par salon (au-delà l'API renvoie
   * 8000+, donc on sous-estime un peu sur les très gros salons — acceptable
   * pour une barre indicative).
   */
  estimatedMessagesTotal: number | null;
  etaMs: number | null;
  assetsDone: number;
  assetsFailed: number;
  /** Décompte des médias téléchargés par type (pour le détail 100 %). */
  assetsByKind: Record<AssetKind, number>;
  /** Total des réactions rencontrées. */
  reactions: number;
}

/** Évènement temps réel pour la mini-console de l'UI. */
export type RunnerLogEvent =
  | { type: 'channel-start'; channel: string }
  | { type: 'batch'; channel: string; count: number }
  | { type: 'media'; channel: string; count: number; kind: AssetKind }
  | { type: 'channel-done'; channel: string; total: number };

export interface RunnerEvents {
  onProgress?: (p: ProgressSnapshot) => void;
  onMediaWait?: (waiting: boolean) => void;
  /** Flux d'évènements de bas niveau (lots, médias) — alimente la console. */
  onLog?: (e: RunnerLogEvent) => void;
  onPaused?: (reason: string) => void;
  onDone?: (status: RunStatus) => void;
}

/**
 * Options de l'exécution d'un run — concurrence salons typiquement.
 */
export interface RunnerOptions {
  signal?: AbortSignal;
  /**
   * Nombre maximum de salons traités en parallèle dans un même run.
   * Défaut 1 (comportement historique séquentiel). Capé à 3 par
   * `perf-profile.clampParallel` (rate-limit Discord, cf. Phase 1).
   *
   * En profil `low` la concurrence vaut 1 (faible RAM = on évite la
   * pression mémoire des batches en parallèle). En `balanced` 2, en
   * `fast` 3 — c'est le contrôleur qui passe la valeur du profil.
   */
  channelConcurrency?: number;
  /**
   * Pré-comptage précis : relance 2 recherches par salon plafonné à 8000
   * (dichotomie). Désactivé en rythme discret (une recherche par salon, pas
   * plus : chaque appel `search` compte dans la signature). Défaut true.
   */
  preciseCount?: boolean;
  /** En dessous de ce nombre de salons, réutilise seulement les comptages du pré-vol. */
  preCountFromChannels?: number;
  /** Développe un plan enregistré, en réutilisant la page lue pour trouver les fils. */
  discoverThreads?: (
    guildId: Snowflake, channels: RawChannel[], readFirstPage: (id: Snowflake) => Promise<RawMessage[]>,
  ) => Promise<RawChannel[]>;
  /**
   * Comptage par salon déjà connu (pré-vol mis en cache) : `undefined` si
   * inconnu, `null` si la recherche a été tentée sans résultat.
   */
  knownCount?: (channelId: Snowflake) => number | null | undefined;
}

/**
 * Borne basse de pagination : id-timestamp en dessous duquel aucun message ne
 * peut plus être retenu — on peut alors arrêter de paginer ce salon.
 *
 * - Une zone `manual` peut viser n'importe quel message ancien → aucune borne.
 * - Mode `all` (ET) : le message doit satisfaire CHAQUE zone, donc rester au-
 *   dessus de la plus tardive des périodes non-niées → borne = max(afterMs).
 * - Mode `any` (OU) : on ne peut borner que si TOUTES les zones sont des
 *   périodes datées non-niées → borne = min(afterMs).
 */
function paginationLowerBound(
  zones: SelectionZone[],
  mode: ZoneMode,
): number | undefined {
  if (zones.length === 0) return undefined;
  if (zones.some((z) => z.kind === 'manual')) return undefined;

  const datedPeriods = zones.filter(
    (z): z is SelectionZone & { kind: 'period'; afterMs: number } =>
      z.kind === 'period' && !z.negate && z.afterMs !== undefined,
  );
  if (datedPeriods.length === 0) return undefined;

  if (mode === 'all') {
    return Math.max(...datedPeriods.map((z) => z.afterMs));
  }
  // mode `any` : toute zone non-période interdit de borner.
  if (datedPeriods.length !== zones.length) return undefined;
  return Math.min(...datedPeriods.map((z) => z.afterMs));
}

/** Plancher d'un salon : le sien, sinon celui du run (exports d'avant le 23/12/2026). */
const floorOf = (run: ExportRun, ch: ChannelProgress): number | undefined => ch.sinceMs ?? run.options.sinceMs;

/** Crée le run + les enregistrements de salon. Renvoie l'id du run. */
export async function planGuildExport(
  store: CheckpointStore,
  guild: { id: Snowflake; name: string },
  channels: RawChannel[],
  options: ExportOptions,
  deferThreads = false,
  meta: Pick<ExportRun, 'origin' | 'baseline' | 'saveAs'> = {},
): Promise<string> {
  const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = Date.now();
  const run: ExportRun = {
    id: runId,
    guildId: guild.id,
    guildName: guild.name,
    status: 'in_progress',
    options,
    origin: 'user',
    ...meta,
    ...(deferThreads && { threadsPending: options.includeThreads, selectedChannelCount: channels.length }),
    createdAt: now,
    updatedAt: now,
  };
  await store.putRunPlan(run, channelPlan(runId, channels));
  return runId;
}

function channelPlan(runId: string, channels: RawChannel[]): ChannelProgress[] {
  // Map id → nom pour résoudre le parent d'un thread (types 10/11/12).
  // Permet au packager de préfixer le slug d'un thread par son parent
  // (Sam 2026-05-19 : threads séparés en fichiers, nommage clair).
  const nameById = new Map<string, string>();
  for (const ch of channels) nameById.set(ch.id, ch.name ?? ch.id);
  return channels.map((ch): ChannelProgress => {
    const isThread = ch.type === 10 || ch.type === 11 || ch.type === 12;
    const parentName = (isThread && ch.parent_id)
      ? nameById.get(ch.parent_id) ?? null
      : null;
    return {
      runId,
      channelId: ch.id,
      name: ch.name ?? ch.id,
      category: parentName,
      type: ch.type,
      status: 'pending',
      cursor: null,
      messageCount: 0,
    };
  });
}

export class ExportRunner {
  private assetsDone = 0;
  private assetsFailed = 0;
  private reactions = 0;
  private readonly assetResults = new Map<string, Pick<StoredAsset, 'status' | 'url' | 'cdnRefusal'>>();
  private readonly assetRequests = new Map<string, Promise<boolean>>();
  private readonly mediaSlots = new Set<Promise<boolean>>();
  private readonly firstPages = new Map<Snowflake, RawMessage[]>();
  private readonly inaccessible = new Map<Snowflake, string>();
  private readonly failedThisRun = new Set<string>();
  private cachedCountsOnly = false;
  /**
   * Total estimé de messages attendus sur tout le run, calculé via l'API
   * `search` au démarrage. `null` tant que le pré-comptage n'a pas eu lieu
   * ou s'il a complètement échoué (perms manquantes, rate-limit excédé).
   * La UI s'en sert pour rendre la barre fluide ; sinon retombe sur
   * `channelsDone/channelsTotal`.
   */
  private estimatedMessagesTotal: number | null = null;
  private etaCountReliable = false;
  private firstSample: { messages: number; at: number } | null = null;
  private readonly assetsByKind: Record<AssetKind, number> = {
    image: 0,
    video: 0,
    audio: 0,
    file: 0,
    emoji: 0,
    avatar: 0,
  };

  constructor(
    private readonly api: DiscordApi,
    private readonly store: CheckpointStore,
    private readonly events: RunnerEvents = {},
    private readonly options: RunnerOptions = {},
  ) {}

  /**
   * Exécute (ou reprend) un run. Les enregistrements de salon doivent déjà
   * exister (cf. `planGuildExport`). Renvoie le statut final.
   *
   * Concurrence salons (Phase 1) — quand `options.channelConcurrency > 1`,
   * jusqu'à N salons sont traités en parallèle. Implémentation : sémaphore
   * par run (workers permanents qui consomment une file partagée). Sur
   * `paused` (quota / 401) on attend que les workers en cours terminent
   * leur tour avant de revenir, pour ne pas laisser un salon à moitié écrit
   * sans curseur cohérent.
   */
  async run(runId: string): Promise<RunStatus> {
    try {
      return await this.execute(runId);
    } catch (e) {
      if (this.options.signal?.aborted) return 'paused';
      if (isStopError(e) || !(e instanceof DiscordApiError)) throw e;
      // Une panne persistante est reprenable au curseur, même pendant
      // la découverte. Ne pas laisser un faux « en cours » dans IndexedDB.
      await this.store.patchRun(runId, { status: 'paused', error: e.message });
      return 'paused';
    } finally {
      this.firstPages.clear();
      this.inaccessible.clear();
    }
  }

  private async execute(runId: string): Promise<RunStatus> {
    const run = await this.store.getRun(runId);
    if (!run) throw new Error(`run introuvable : ${runId}`);
    await this.store.patchRun(runId, { status: 'in_progress', stopReason: undefined });
    this.assetResults.clear();
    this.failedThisRun.clear();
    this.assetsDone = 0;
    this.assetsFailed = 0;
    this.reactions = 0;
    this.firstSample = null;
    this.etaCountReliable = false;
    for (const kind of Object.keys(this.assetsByKind) as AssetKind[]) this.assetsByKind[kind] = 0;
    const retry: StoredAsset[] = [];
    await this.store.forEachAsset(runId, (asset) => {
      this.recordAsset(asset);
      if (asset.status === 'failed' && !asset.cdnRefusal && canRetryMedia(asset)) {
        retry.push(asset);
      }
    });

    let channels = await this.store.getChannels(runId);
    const selectionSize = run.selectedChannelCount ?? channels.length;
    this.cachedCountsOnly = selectionSize < (this.options.preCountFromChannels ?? 0);
    let pending: ChannelProgress[];
    const concurrency = clampChannelConcurrency(
      this.options.channelConcurrency ?? 1,
    );

    // Pré-comptage des messages attendus, en parallèle, avant de démarrer.
    // 1 appel `messages/search?channel_id=X&limit=1` par salon pending, qui
    // renvoie `total_results` plafonné à 8000 (limite ES Discord). Au-delà
    // on sous-estime un peu, mais ça suffit largement à pondérer la barre.
    // Échec d'estimation = on retombe sur le calcul historique côté UI ;
    // pas de blocage du run sur un pré-comptage qui foire.
    try {
      if (run.threadsPending && this.options.discoverThreads) {
        const selected = channels.map((ch) => ({ id: ch.channelId, type: ch.type, name: ch.name }));
        const expanded = await this.options.discoverThreads(
          run.guildId, selected, (id) => this.discoverPage(id),
        );
        this.options.signal?.throwIfAborted();
        // Seuls les nouveaux fils sont ajoutés. Le plan complet et le
        // drapeau forment un seul checkpoint, même si l'offscreen s'arrête.
        const existing = new Set(channels.map((ch) => ch.channelId));
        const added = channelPlan(runId, expanded).filter((ch) => !existing.has(ch.channelId));
        if (!await this.store.finishThreadDiscovery(runId, added)) return 'paused';
        channels = [...channels, ...added];
      }
      if (run.options.floors) channels = await this.applyFloors(run, channels, run.options.floors);
      pending = channels.filter((ch) => ch.status !== 'done' && ch.status !== 'skipped');
      if (run.options.media.server) await this.fetchServerAssets(run);
      await this.preCount(run.guildId, pending);
      if (this.estimatedMessagesTotal !== null) {
        this.estimatedMessagesTotal += channels.reduce((sum, ch) =>
          sum + (ch.status === 'done' || ch.status === 'skipped' ? ch.messageCount : 0), 0);
      }
      if (run.options.zones.length > 0 || pending.some((ch) => floorOf(run, ch) !== undefined)) this.etaCountReliable = false;
    } catch (e) {
      if (!isStopError(e)) throw e;
      await this.pauseForStop(runId, e);
      return 'paused';
    }
    // Premier broadcast avec l'estimation totale, AVANT toute pagination —
    // la barre est ainsi prête à afficher du % dès le premier batch.
    if (this.events.onProgress) {
      await this.emitProgress(runId, null);
    }

    let anyPartial = false;
    let paused = false;
    let cursor = 0;

    const takeNext = (): ChannelProgress | undefined => {
      if (paused) return undefined;
      const ch = pending[cursor];
      cursor += 1;
      return ch;
    };

    const worker = async (): Promise<void> => {
      for (;;) {
        const ch = takeNext();
        if (!ch) return;
        let outcome: 'done' | 'partial' | 'paused';
        try {
          outcome = await this.runChannel(run, ch);
        } catch (e) {
          // Arrêt net (session, refus, protection, rythme, onglet) venu de
          // n'importe quel appel du salon : run en pause, curseur intact.
          if (!isStopError(e)) throw e;
          await this.pauseForStop(run.id, e);
          outcome = 'paused';
        }
        if (outcome === 'paused') {
          // Le premier `paused` arme le drapeau : les autres workers finiront
          // leur salon en cours puis sortiront sans en commencer un nouveau.
          paused = true;
          return;
        }
        if (outcome === 'partial') anyPartial = true;
      }
    };

    const workers: Promise<void>[] = [];
    for (let i = 0; i < Math.max(1, Math.min(concurrency, pending.length)); i += 1) {
      workers.push(worker());
    }
    const results = await Promise.allSettled(workers);
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason;
    }

    if (paused) {
      const latest = await this.store.getRun(runId);
      this.events.onPaused?.(latest?.error ?? 'run en pause');
      this.events.onDone?.('paused');
      return 'paused';
    }

    // Un ancien échec peut être derrière le curseur. Laisser d'abord la
    // pagination présenter une URL renouvelée, puis traiter les oubliés.
    await processMedia(retry.values(), retry.length, async (asset) => {
      await this.fetchAsset(runId, asset.channelId, asset);
    });
    const finalStatus: RunStatus = anyPartial ? 'partial' : 'completed';
    await this.store.patchRun(runId, { status: finalStatus });
    await this.emitProgress(runId, null);
    this.events.onDone?.(finalStatus);
    return finalStatus;
  }

  /**
   * Pose le plancher des salons pas encore commencés, fils découverts compris. À la reprise, un salon déjà entamé
   * garde le sien : le changer en route laisserait un trou ou des doublons.
   */
  private async applyFloors(
    run: ExportRun, channels: ChannelProgress[], scope: CoverageScope,
  ): Promise<ChannelProgress[]> {
    const covered = await loadCoverage(this.store, run.guildId, scope, run.options);
    return Promise.all(channels.map(async (ch) => {
      const sinceMs = covered.get(ch.channelId);
      if (sinceMs === undefined || ch.sinceMs !== undefined || ch.cursor !== null || ch.status === 'done') return ch;
      await this.store.patchChannel(run.id, ch.channelId, { sinceMs });
      return { ...ch, sinceMs };
    }));
  }

  private async discoverPage(id: Snowflake, retry = true): Promise<RawMessage[]> {
    const { signal } = this.options;
    signal?.throwIfAborted();
    try {
      const page = await this.api.getMessages(id, undefined, signal);
      signal?.throwIfAborted();
      if (this.firstPages.size < MAX_FIRST_PAGES) this.firstPages.set(id, page);
      return page;
    } catch (e) {
      // Récupérer aussi les fils actifs de la page, avant de figer le plan.
      // Seul un HTTP 5xx explicite, sans arrêt Discord, autorise un autre GET.
      if (e instanceof DiscordApiError) {
        if (retry && e.kind === 'unknown' && e.status >= 500 && e.status < 600) {
          return this.discoverPage(id, false);
        }
        if (e.kind === 'forbidden' || e.kind === 'not_found') this.inaccessible.set(id, e.message);
      }
      throw e;
    }
  }

  /**
   * Les emojis et stickers du serveur. Deux lectures de plus par export ; un
   * refus ne fait que les laisser de côté, un arrêt net met le run en pause.
   */
  private async fetchServerAssets(run: ExportRun): Promise<void> {
    if (run.guildId === '@me') return;
    const assets: AssetDescriptor[] = [];
    for (const list of [
      () => this.api.getGuildEmojis(run.guildId, this.options.signal),
      () => this.api.getGuildStickers(run.guildId, this.options.signal),
    ]) {
      try {
        assets.push(...await list());
      } catch (e) {
        if (isStopError(e) || !(e instanceof DiscordApiError)) throw e;
        recordEvent('warn', `emojis/stickers du serveur : ${e.message}`);
      }
    }
    await processMedia(assets.values(), assets.length, async (asset) => {
      await this.fetchAsset(run.id, SERVER_ASSETS, asset);
    });
  }

  /** Met le run en pause sur un arrêt net, avec sa raison (reprenable). */
  private async pauseForStop(runId: string, e: DiscordApiError): Promise<void> {
    await this.store.patchRun(runId, {
      status: 'paused',
      error: stopMessage(e.kind),
      stopReason: e.kind as StopKind,
    });
  }

  /** Traite un salon. Renvoie 'done' | 'partial' | 'paused'. */
  private async runChannel(
    run: ExportRun,
    channel: ChannelProgress,
  ): Promise<'done' | 'partial' | 'paused'> {
    this.options.signal?.throwIfAborted();
    const denied = this.inaccessible.get(channel.channelId);
    if (denied !== undefined) {
      await this.store.patchChannel(run.id, channel.channelId, { status: 'partial', error: denied });
      return 'partial';
    }
    await this.store.patchChannel(run.id, channel.channelId, {
      status: 'in_progress',
    });
    this.events.onLog?.({ type: 'channel-start', channel: channel.name });

    // Un forum n'a pas de messages propres : c'est un conteneur de posts.
    // Chaque post est un thread, exporté comme un salon à part entière
    // (ajouté à la liste par le contrôleur quand « inclure les threads »).
    if (channel.type === ChannelType.GUILD_FORUM) {
      await this.store.patchChannel(run.id, channel.channelId, {
        status: 'done',
        messageCount: 0,
      });
      this.events.onLog?.({ type: 'channel-done', channel: channel.name, total: 0 });
      return 'done';
    }

    let cursor = channel.cursor;
    let count = channel.messageCount;

    for (;;) {
      // Garde-fou quota avant chaque lot.
      const quota = await this.store.estimateQuota();
      if (quota && quota.ratio >= QUOTA_PAUSE_RATIO) {
        await this.store.patchRun(run.id, {
          status: 'paused',
          error: 'Quota de stockage presque atteint',
        });
        return 'paused';
      }

      let batch: RawMessage[];
      try {
        this.options.signal?.throwIfAborted();
        const firstPage = cursor === null ? this.firstPages.get(channel.channelId) : undefined;
        this.firstPages.delete(channel.channelId);
        batch = firstPage ?? await this.api.getMessages(channel.channelId, cursor ?? undefined, this.options.signal);
        this.options.signal?.throwIfAborted();
      } catch (e) {
        if (
          e instanceof DiscordApiError
          && (e.kind === 'forbidden' || e.kind === 'not_found')
        ) {
          await this.store.patchChannel(run.id, channel.channelId, {
            status: 'partial',
            error: e.message,
          });
          return 'partial';
        }
        throw e;
      }

      if (batch.length === 0) break;

      const kept = this.filterMessages(batch, run.options, channel.channelId, floorOf(run, channel));
      await this.persistBatch(run, channel, kept);
      count += kept.length;

      // Curseur = id du plus ancien message du lot (lot trié récent→ancien).
      cursor = batch[batch.length - 1]?.id ?? cursor;
      await this.store.patchChannel(run.id, channel.channelId, {
        cursor,
        messageCount: count,
      });
      await this.emitProgress(run.id, channel.channelId);

      // Borne basse atteinte (plus vieux que `afterMs`) → on arrête ce salon.
      if (this.reachedLowerBound(batch, run.options, floorOf(run, channel))) break;
      if (batch.length < 100) break;
    }

    await this.store.patchChannel(run.id, channel.channelId, {
      status: 'done',
      messageCount: count,
    });
    this.events.onLog?.({ type: 'channel-done', channel: channel.name, total: count });
    return 'done';
  }

  /** Écrit les messages puis télécharge leurs médias au fil de l'eau. */
  private async persistBatch(
    run: ExportRun,
    channel: ChannelProgress,
    messages: RawMessage[],
  ): Promise<void> {
    // Enrichit chaque réaction de la liste des utilisateurs (avant écriture,
    // pour que le message persisté soit complet). Coûteux → derrière l'option.
    if (run.options.includeReactionUsers) {
      await this.enrichReactionUsers(channel.channelId, messages);
    }
    // Sentinelle de schéma — détecte les champs Discord inconnus pour qu'on
    // sache quand Vespry doit être mis à jour. Non bloquant.
    for (const m of messages) watchMessageSchema(m);

    const stored: StoredMessage[] = messages.map((m) => ({
      runId: run.id,
      channelId: channel.channelId,
      messageId: m.id,
      message: m,
    }));
    this.options.signal?.throwIfAborted();
    await this.store.appendMessages(stored);
    for (const m of messages) {
      for (const r of m.reactions ?? []) this.reactions += r.count;
    }
    if (messages.length > 0) {
      this.events.onLog?.({
        type: 'batch',
        channel: channel.name,
        count: messages.length,
      });
    }

    const assets = new Map<string, AssetDescriptor>();
    for (const message of messages) {
      for (const asset of collectAssets(message, run.options.media)) {
        // « Médias seuls » : ni visages ni emojis, seulement ce qui a été posté.
        if (isMediaOnly(run.options.formats) && (asset.kind === 'avatar' || asset.kind === 'emoji')) continue;
        assets.set(asset.assetId, asset);
      }
    }
    const byKind: Partial<Record<AssetKind, number>> = {};
    await processMedia(assets.values(), assets.size, async (asset) => {
      const ok = await this.fetchAsset(run.id, channel.channelId, asset);
      if (ok) byKind[asset.kind] = (byKind[asset.kind] ?? 0) + 1;
    });
    for (const [kind, count] of Object.entries(byKind)) {
      this.events.onLog?.({
        type: 'media',
        channel: channel.name,
        count,
        kind: kind as AssetKind,
      });
    }
  }

  /**
   * Récupère la liste des utilisateurs ayant réagi à chaque message et la
   * pose dans `reaction.users`. Un appel API par emoji distinct — l'échec
   * d'une réaction n'interrompt pas l'export.
   */
  private async enrichReactionUsers(
    channelId: Snowflake,
    messages: RawMessage[],
  ): Promise<void> {
    for (const m of messages) {
      for (const r of m.reactions ?? []) {
        try {
          this.options.signal?.throwIfAborted();
          r.users = await this.api.getReactions(channelId, m.id, r.emoji);
        } catch (e) {
          // Un arrêt net remonte (le run se met en pause) ; un échec ponctuel
          // sur une réaction n'interrompt pas l'export.
          this.options.signal?.throwIfAborted();
          if (isStopError(e)) throw e;
        }
      }
    }
  }

  private recordAsset(asset: StoredAsset): void {
    if (this.assetResults.get(asset.assetId)?.status === 'failed') this.assetsFailed -= 1;
    this.assetResults.set(asset.assetId, {
      status: asset.status, url: asset.url, ...(asset.cdnRefusal && { cdnRefusal: asset.cdnRefusal }),
    });
    if (asset.status === 'done') {
      this.assetsDone += 1;
      this.assetsByKind[asset.kind] += 1;
    }
    if (asset.status === 'failed') this.assetsFailed += 1;
  }

  /** Réserve l'identifiant avant l'attente de concurrence, même entre salons. */
  private async fetchAsset(runId: string, channelId: string, asset: AssetDescriptor): Promise<boolean> {
    if (this.assetRequests.has(asset.assetId)) {
      await this.assetRequests.get(asset.assetId);
      return false;
    }
    const previous = this.assetResults.get(asset.assetId);
    if (previous?.status === 'done') return false;
    // Un lien signé renouvelé peut débloquer une pièce jointe. En revanche,
    // les URLs d'avatars et d'emojis en échec ne sont pas signées.
    if (previous?.status === 'failed' && (
      this.failedThisRun.has(asset.assetId) || (previous.cdnRefusal && previous.url === asset.url)
      || !canRetryMedia(asset)
    )) return false;

    const job = this.downloadWithSlot(runId, channelId, asset);
    this.assetRequests.set(asset.assetId, job);
    try {
      return await job;
    } finally {
      this.assetRequests.delete(asset.assetId);
    }
  }

  private async downloadWithSlot(runId: string, channelId: string, asset: AssetDescriptor): Promise<boolean> {
    while (this.mediaSlots.size >= MEDIA_CONCURRENCY) {
      // Un échec de stockage est propagé à son worker. Les autres places
      // restent valides et les requêtes déjà parties peuvent finir.
      await Promise.race([...this.mediaSlots].map((job) => job.catch(() => false)));
    }
    const job = this.downloadAsset(runId, channelId, asset);
    this.mediaSlots.add(job);
    if (this.mediaSlots.size === 1) this.events.onMediaWait?.(true);
    try {
      return await job;
    } finally {
      this.mediaSlots.delete(job);
      if (this.mediaSlots.size === 0) this.events.onMediaWait?.(false);
    }
  }

  /** Télécharge un média. Renvoie true si réussi. */
  private async downloadAsset(
    runId: string,
    channelId: Snowflake,
    asset: { assetId: string; url: string; kind: StoredAsset['kind']; filename: string },
  ): Promise<boolean> {
    const pending: StoredAsset = {
      runId,
      assetId: asset.assetId,
      channelId,
      url: asset.url,
      kind: asset.kind,
      filename: asset.filename,
      status: 'pending',
    };
    const { signal } = this.options;
    signal?.throwIfAborted();
    // En cas de crash pendant une reprise, conserver le refus précédent et
    // sa portée jusqu'au remplacement atomique par le résultat du transfert.
    if (!this.assetResults.has(asset.assetId)) await this.store.putAsset(pending);

    let cdnRefusal: 403 | 404 | undefined;
    const blob = await this.api.downloadAsset(asset.url, {
      ...(signal && { signal }),
      onPermanentFailure: (status) => { cdnRefusal = status; },
    });
    signal?.throwIfAborted();
    if (blob) {
      const done: StoredAsset = { ...pending, status: 'done', blob };
      await this.store.putAsset(done);
      this.recordAsset(done);
      return true;
    }
    const failed: StoredAsset = {
      ...pending,
      status: 'failed',
      ...(cdnRefusal && { cdnRefusal }),
      error: cdnRefusal ? `CDN HTTP ${cdnRefusal}` : 'téléchargement interrompu',
    };
    await this.store.putAsset(failed);
    this.failedThisRun.add(asset.assetId);
    this.recordAsset(failed);
    return false;
  }

  /**
   * Garde les messages retenus : zones de sélection (mode + négation), ET le
   * plancher incrémental du salon s'il est défini.
   */
  private filterMessages(
    batch: RawMessage[],
    opts: ExportOptions,
    channelId: string,
    floor: number | undefined,
  ): RawMessage[] {
    let kept = batch;
    if (floor !== undefined) {
      kept = kept.filter((m) => Date.parse(m.timestamp) >= floor);
    }
    if (opts.zones.length === 0) return kept;
    return kept.filter(
      (m) => messageMatchesZones(m, opts.zones, channelId, opts.zoneMode),
    );
  }

  /**
   * Vrai si le lot dépasse la borne basse de pagination — on peut alors
   * arrêter ce salon. La borne est le plus contraignant de : la borne dérivée
   * des zones, et le plancher incrémental du salon (toujours un ET strict).
   */
  private reachedLowerBound(batch: RawMessage[], opts: ExportOptions, floor: number | undefined): boolean {
    const zoneBound = paginationLowerBound(opts.zones, opts.zoneMode);
    const bounds = [zoneBound, floor].filter(
      (b): b is number => b !== undefined,
    );
    if (bounds.length === 0) return false;
    const bound = Math.max(...bounds);
    return batch.some((m) => Date.parse(m.timestamp) < bound);
  }

  private async emitProgress(runId: string, currentChannel: string | null): Promise<void> {
    if (this.events.onProgress) this.events.onProgress(await this.snapshot(runId, currentChannel));
  }

  private eta(messages: number): number | null {
    if (!this.etaCountReliable || this.estimatedMessagesTotal === null) return null;
    const now = performance.now();
    const first = this.firstSample ??= { messages, at: now };
    const delta = messages - first.messages;
    const remaining = this.estimatedMessagesTotal - messages;
    if (delta <= 0 || remaining <= 0) return null;
    return Math.round(remaining * (now - first.at) / delta);
  }

  private async snapshot(
    runId: string,
    currentChannel: string | null,
  ): Promise<ProgressSnapshot> {
    const channels = await this.store.getChannels(runId);
    const run = await this.store.getRun(runId);
    const messagesTotal = channels.reduce((s, c) => s + c.messageCount, 0);
    // Rolling adjust de l'estimation : si la réalité dépasse l'estimation
    // initiale (cas du plafond 8000 par salon dépassé), on étire pour
    // que la barre ne reste pas bloquée à 100 %. Elle NE redescend
    // jamais — on plafonne l'estimation à au moins `messagesTotal`.
    // Cf. feedback Sam (2026-05-19) sur les salons > 8000 messages.
    if (
      this.estimatedMessagesTotal !== null
      && messagesTotal > this.estimatedMessagesTotal
    ) {
      this.estimatedMessagesTotal = messagesTotal;
      this.etaCountReliable = false;
    }
    return {
      runId,
      status: run?.status ?? 'in_progress',
      channelsTotal: channels.length,
      channelsDone: channels.filter(
        (c) => c.status === 'done' || c.status === 'partial' || c.status === 'skipped',
      ).length,
      currentChannel,
      messagesTotal,
      estimatedMessagesTotal: this.estimatedMessagesTotal,
      etaMs: run?.status === 'in_progress' ? this.eta(messagesTotal) : null,
      assetsDone: this.assetsDone,
      assetsFailed: this.assetsFailed,
      assetsByKind: { ...this.assetsByKind },
      reactions: this.reactions,
    };
  }

  /**
   * Lance `searchMessageCount` pour chaque salon pending en parallèle (cap 3
   * pour rester sous le rate-limit Discord ~50/min). Stocke le total estimé
   * dans `this.estimatedMessagesTotal`. Quand une estimation échoue pour un
   * salon donné, on l'ignore — l'estimation totale est juste un peu basse,
   * pas un blocage. Si TOUS les salons échouent, `estimatedMessagesTotal`
   * reste null et la UI retombe sur le calcul par salons.
   */
  private async preCount(
    guildId: Snowflake,
    pending: ChannelProgress[],
  ): Promise<void> {
    if (pending.length === 0) {
      this.estimatedMessagesTotal = 0;
      return;
    }
    // Le Pacer sérialise de toute façon les requêtes ; on aligne la
    // concurrence sur celle des salons pour ne pas empiler des attentes.
    const CONCURRENCY = clampChannelConcurrency(this.options.channelConcurrency ?? 1);
    const counts: (number | null)[] = new Array(pending.length).fill(null);
    let cursor = 0;
    const next = (): number | null => {
      if (cursor >= pending.length) return null;
      const i = cursor;
      cursor += 1;
      return i;
    };
    const isDmGuild = !guildId || guildId === '@me';
    const workers = Array.from({ length: Math.min(CONCURRENCY, pending.length) }, async () => {
      for (;;) {
        const i = next();
        if (i === null) return;
        const ch = pending[i];
        if (!ch) return;
        this.options.signal?.throwIfAborted();
        counts[i] = await this.countChannelMessages(guildId, ch, isDmGuild);
      }
    });
    await Promise.all(workers);
    this.etaCountReliable = counts.every((count) => count !== null && count < SEARCH_CAP_THRESHOLD);
    const total = counts.reduce<number>((s, c) => s + (c ?? 0), 0);
    const anySuccess = counts.some((c) => c !== null);
    this.estimatedMessagesTotal = anySuccess ? total : null;
  }

  /**
   * Compte les messages d'un seul salon, avec dichotomie 1 niveau si la
   * première search plafonne à 8000 (limite ES Discord).
   *
   * - 1 search par défaut (< 8000 → on a la valeur exacte).
   * - Si plafonné, 2 searches supplémentaires bornées par snowflake : moitié
   *   ancienne (`max_id=mid`) + moitié récente (`min_id=mid`). On somme.
   *   Résultat : estimation correcte jusqu'à ~16k messages, sous-estimée
   *   au-delà mais corrigée pendant le run par le rolling adjust de
   *   `snapshot()` (estimatedTotal ne redescend jamais).
   * - Si le salon n'a pas de cursor (jamais paginé), on ne peut pas
   *   borner — on prend l'estimation plafonnée telle quelle.
   */
  private async countChannelMessages(
    guildId: Snowflake,
    ch: ChannelProgress,
    isDmGuild: boolean,
  ): Promise<number | null> {
    const isDmChannel = isDmGuild || ch.type === 1 || ch.type === 3;
    const search = (maxId?: Snowflake, minId?: Snowflake): Promise<number | null> =>
      isDmChannel
        ? this.api.searchDmMessageCount(ch.channelId, maxId, minId)
        : this.api.searchMessageCount(guildId, ch.channelId, maxId, minId);

    const known = this.options.knownCount?.(ch.channelId);
    if (this.cachedCountsOnly) return known ?? null;
    const initial = known !== undefined ? known : await search();
    if (initial === null) return null;
    // Seuil 8000 = plafond ES Discord. < 8000 = valeur exacte, on s'arrête.
    if (initial < SEARCH_CAP_THRESHOLD) return initial;
    // Rythme discret : une seule recherche par salon (sous-estimation acceptée,
    // corrigée en cours de run par `snapshot()`).
    if (this.options.preciseCount === false) return initial;

    // Plafonné : on cherche le `last_message_id` pour fixer la borne haute,
    // puis on coupe en deux par snowflake midpoint. Si pas de last_msg,
    // on retombe sur la valeur plafonnée brute.
    let lastId: Snowflake | null = null;
    try {
      const channel = await this.api.getChannel(ch.channelId);
      lastId = channel.last_message_id ?? null;
    } catch { /* salon supprimé / permission perdue — fallback */ }
    if (!lastId) return initial;

    const midId = snowflakeMidpoint(lastId);
    if (!midId) return initial;

    const oldHalf = await search(midId); // max_id = mid → moitié ancienne (de 0 à mid)
    const newHalf = await search(undefined, midId); // min_id = mid → moitié récente
    if (oldHalf === null && newHalf === null) return initial;
    return (oldHalf ?? 0) + (newHalf ?? 0);
  }
}

/**
 * Au-delà de ce seuil, on considère le `total_results` plafonné par l'index
 * Elasticsearch de Discord (limite ES ≈ 8000). On déclenche alors une
 * dichotomie temporelle pour affiner.
 */
const SEARCH_CAP_THRESHOLD = 8000;

/**
 * Snowflake médian entre 0 et `lastId` — temporellement, c'est le moment
 * "milieu de l'histoire" du salon. Sert à la dichotomie pour estimer un
 * salon plafonné à 8000.
 *
 * Discord snowflake = 64 bits avec timestamp_ms en bits 22..63. Diviser
 * par 2 le snowflake brut divise par 2 le timestamp depuis l'epoch Discord,
 * ce qui produit un point qui borne en pratique la moitié temporelle.
 *
 * Renvoie null si `lastId` n'est pas un nombre valide.
 */
function snowflakeMidpoint(lastId: Snowflake): Snowflake | null {
  try {
    const n = BigInt(lastId);
    if (n <= 0n) return null;
    return (n / 2n).toString();
  } catch {
    // silencieux : entrée non-numérique, le JSDoc documente le contrat null.
    return null;
  }
}
