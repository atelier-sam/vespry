/**
 * Ménage : agir en masse sur SES PROPRES messages. Types et règles pures.
 *
 * Deux temps : `plan` (lecture seule, dresse la liste) puis `run` (agit sur
 * cette liste et sur rien d'autre). Une seule fonction, `verdict`, décide si un
 * message peut être touché ; elle sert au plan ET juste avant chaque action.
 */
import { messageMatchesZones, type SelectionZone } from './checkpoint-types';
import { PACE_PROFILES, type MsRange, type PaceMode, type PaceWait } from './pacer';
import { MAX_CONTENT_LENGTH } from './transport';
import type { RawEmoji, RawMessage, Snowflake, StopKind } from './types';

/** Base IndexedDB des ménages (effacée par la réinitialisation, `reset-vespry.ts`). */
export const CLEANUP_DB_NAME = 'vespry-cleanup';

export type CleanupAction = 'delete' | 'edit' | 'unreact';

/** Un salon, un fil ou une conversation privée. `type` = `ChannelType` Discord. */
export interface CleanupChannel {
  id: Snowflake;
  name: string;
  type: number;
}

export type CleanupScope =
  /** `channels: 'all'` = tout le serveur, fils compris. Sinon exactement ces salons et fils. */
  | { kind: 'guild'; guildId: Snowflake; guildName: string; channels: 'all' | CleanupChannel[] }
  | { kind: 'dm'; channels: CleanupChannel[] };

/** Tous les filtres s'appliquent ensemble (ET). */
export interface CleanupFilters {
  /** Posté à cette date ou après (epoch ms). */
  afterMs?: number;
  /** Posté à cette date ou avant (epoch ms). */
  beforeMs?: number;
  keyword?: string;
  hasAttachment?: boolean;
  hasLink?: boolean;
  /** Ne jamais toucher un message épinglé. Activé si absent. */
  keepPinned?: boolean;
}

export interface CleanupRequest {
  action: CleanupAction;
  scope: CleanupScope;
  filters: CleanupFilters;
  /** Nouveau texte, obligatoire avec `edit`, interdit sinon. */
  replacement?: string;
  /** Messages cochés à la main dans UN salon : rien d'autre n'est touché. Réservé à `delete`. */
  messageIds?: Snowflake[];
}

/**
 * - `planning` : recherche en cours (ou en attente d'un export) ;
 * - `planned`  : liste prête, rien n'a été touché, attend `run` ;
 * - `running`  : agit (ou attend un export) ;
 * - `paused`   : interrompu, reprenable ; `phase` dit où ;
 * - `completed` / `partial` : fini, `partial` = des refus ou des échecs.
 */
export type CleanupStatus = 'planning' | 'planned' | 'running' | 'paused' | 'completed' | 'partial';

/**
 * Raison d'une pause. `StopKind` : arrêt net de l'export, mêmes textes
 * (`stop.*`). Les autres ont leur texte sous `cleanup.stop.*`.
 */
export type CleanupStop =
  | StopKind
  /** Mise en pause par l'utilisateur. */
  | 'user'
  /** Navigateur fermé ou plantage : attend un clic, une suppression ne repart pas seule. */
  | 'interrupted'
  /** L'index de recherche de Discord n'est toujours pas prêt. */
  | 'index'
  /** Plusieurs échecs de suite (réseau, serveur Discord). */
  | 'errors'
  /** Le compte connecté n'est pas celui du ménage. */
  | 'account';

const OWN_STOPS: ReadonlySet<CleanupStop> = new Set(['user', 'interrupted', 'index', 'errors', 'account']);

/** Clé du texte d'une pause, dans les langues de l'interface. */
export const stopKey = (stop: CleanupStop): string => `${OWN_STOPS.has(stop) ? 'cleanup.stop' : 'stop'}.${stop}`;

/** Pourquoi un message trouvé n'est pas touché. */
export type SkipReason =
  /** Message système (arrivée, épinglage, appel…) ou d'une application. */
  | 'system'
  | 'pinned'
  /** Hors dates, hors mot-clé, sans pièce jointe ou sans lien. */
  | 'filtered'
  /** Dans un salon ou un fil qui n'a pas été choisi, ou absent des messages cochés. */
  | 'elsewhere'
  /** Réécriture d'un message sans texte (image seule, transfert). */
  | 'no-text'
  /** Super-réaction : la route autorisée ne retire que les réactions normales. */
  | 'super-reaction'
  /** Message ou emoji incomplet, ou message coché introuvable : impossible de décider, donc jamais touché. */
  | 'unreadable'
  /** Écrit par quelqu'un d'autre. */
  | 'not-mine';

export const SKIP_REASONS: readonly SkipReason[] = [
  'system', 'pinned', 'filtered', 'elsewhere', 'no-text', 'super-reaction', 'unreadable', 'not-mine',
];

export interface CleanupCounts {
  /** Messages (ou réactions) retenus par le plan. */
  found: number;
  done: number;
  /** Déjà supprimés, ou réaction déjà retirée. */
  gone: number;
  /** Refus de Discord : message isolé, ou reste d'un salon fermé ou d'un fil archivé. */
  refused: number;
  failed: number;
  /** Retenus par le plan, épargnés au contrôle fait juste avant d'agir (épinglé ou modifié depuis…). */
  spared: number;
  /** Écartés par le plan, donc absents de `found`. */
  skipped: Record<SkipReason, number>;
}

export const zeroCounts = (): CleanupCounts => ({
  found: 0,
  done: 0,
  gone: 0,
  refused: 0,
  failed: 0,
  spared: 0,
  skipped: Object.fromEntries(SKIP_REASONS.map((r) => [r, 0])) as Record<SkipReason, number>,
});

export interface CleanupSample {
  channelId: Snowflake;
  channelName: string | null;
  messageId: Snowflake;
  timestampMs: number;
  /** Texte coupé à `SAMPLE_TEXT` caractères. */
  text: string;
  attachments: number;
  /** `unreact` : l'emoji retiré. */
  emoji?: RawEmoji;
}

export const SAMPLE_SIZE = 20;
const SAMPLE_TEXT = 200;

/** Où en est la recherche : de quoi la reprendre à la page près. */
export interface CleanupScan {
  /** Index du salon en cours (toujours 0 pour une recherche sur tout un serveur). */
  segment: number;
  /** Id du plus ancien message déjà vu dans ce segment. */
  before: Snowflake | null;
  /** Résultats fantômes à sauter (l'index cite des messages disparus). */
  offset: number;
}

/** Un ménage, tel qu'il est enregistré. */
export interface CleanupJob {
  id: string;
  /** Compte qui l'a créé. Un autre compte ne peut ni le lancer ni le reprendre. */
  accountId: Snowflake;
  action: CleanupAction;
  scope: CleanupScope;
  filters: CleanupFilters;
  replacement?: string;
  /** Cf. `CleanupRequest.messageIds`. */
  messageIds?: Snowflake[];
  status: CleanupStatus;
  phase: 'plan' | 'run';
  stop?: CleanupStop;
  scan: CleanupScan;
  /** `unreact` : salons à parcourir (fils découverts compris), figés une fois listés. */
  walk?: CleanupChannel[];
  /** Salons et fils où le plan a retenu au moins un message : ce que la copie d'avant ménage doit contenir. */
  foundIn: CleanupChannel[];
  counts: CleanupCounts;
  /** Messages examinés par la recherche. */
  seen: number;
  /** Pages qui ont donné au moins un message : autant de relectures à prévoir avant d'agir. */
  pages: number;
  sample: CleanupSample[];
  /** La liste peut manquer des messages : index en construction, ou salon illisible. */
  incomplete: boolean;
  createdAt: number;
  updatedAt: number;
}

export type TargetState = 'pending' | 'done' | 'gone' | 'refused' | 'failed' | 'spared';

/** Un message (ou une réaction) retenu. Le texte du message n'est pas gardé. */
export interface CleanupTarget {
  jobId: string;
  /** Ordre de traitement. */
  seq: number;
  channelId: Snowflake;
  messageId: Snowflake;
  authorId: Snowflake;
  timestampMs: number;
  emoji?: RawEmoji;
  state: TargetState;
  /** Raison d'un `spared`, ou message d'un `failed` / `refused`. */
  note?: string;
}

/** Vue diffusée aux écrans. */
export interface CleanupView {
  id: string;
  action: CleanupAction;
  scope: CleanupScope;
  filters: CleanupFilters;
  replacement?: string;
  /** Nombre de messages cochés à la main ; absent pour une recherche par filtres. */
  picked?: number;
  status: CleanupStatus;
  phase: 'plan' | 'run';
  stop?: CleanupStop;
  counts: CleanupCounts;
  seen: number;
  /** Cf. `CleanupJob.foundIn`. */
  foundIn: CleanupChannel[];
  sample: CleanupSample[];
  incomplete: boolean;
  createdAt: number;
  /** Durée de ce qui reste, au rythme actuel et pauses comprises. Null pendant la recherche. */
  estimatedMs: number | null;
  /** Ce qu'on attend : la fin d'un export, ou une pause du rythme. */
  waiting: 'export' | PaceWait | null;
  log: string[];
}

/** Refus d'une commande. Texte : `cleanup.error.<code>`. */
export type CleanupError =
  | 'no-session'
  | 'scope'
  | 'dates'
  | 'keyword'
  | 'replacement'
  | 'not-found'
  /** Commande impossible dans l'état actuel (lancer un ménage déjà fini…). */
  | 'state'
  | 'account'
  | 'storage';

export const MAX_KEYWORD_LENGTH = 100;

export const isId = (v: unknown): v is string => typeof v === 'string' && /^\d{1,25}$/.test(v);
const isDate = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Contrôle d'une demande venue d'une vue. Null = acceptée. */
export function requestError(req: CleanupRequest): CleanupError | null {
  const { action, scope, filters, replacement } = req;
  if (action !== 'delete' && action !== 'edit' && action !== 'unreact') return 'state';
  const { channels } = scope;
  if (scope.kind === 'guild' ? !isId(scope.guildId) : scope.kind !== 'dm' || !Array.isArray(channels)) return 'scope';
  if (channels !== 'all' && (!Array.isArray(channels) || channels.length === 0 || !channels.every((c) => isId(c.id)))) {
    return 'scope';
  }
  const { afterMs, beforeMs, keyword } = filters;
  if ((afterMs !== undefined && !isDate(afterMs)) || (beforeMs !== undefined && !isDate(beforeMs))) return 'dates';
  if (afterMs !== undefined && beforeMs !== undefined && afterMs > beforeMs) return 'dates';
  // Un mot-clé vide n'est pas « pas de filtre » : l'utilisateur croirait avoir filtré.
  if (keyword !== undefined && (keyword.trim().length === 0 || keyword.trim().length > MAX_KEYWORD_LENGTH)) return 'keyword';
  if (action === 'edit') {
    if (typeof replacement !== 'string' || !replacement.trim() || replacement.length > MAX_CONTENT_LENGTH) return 'replacement';
  } else if (replacement !== undefined) return 'replacement';
  const { messageIds } = req;
  if (messageIds !== undefined) {
    if (action !== 'delete') return 'state';
    // Une liste vide n'est pas « pas de liste » : elle ne doit jamais viser tout le salon.
    if (!Array.isArray(messageIds) || messageIds.length === 0 || !messageIds.every(isId)) return 'scope';
    if (channels === 'all' || channels.length !== 1) return 'scope';
  }
  return null;
}

/** Écrits par une personne : message ordinaire et réponse. Tout le reste est système ou d'application. */
const USER_MESSAGE_TYPES: ReadonlySet<number> = new Set([0, 19]);

/**
 * Assez complet pour décider ? Un champ absent ne doit jamais valoir « rien ne
 * s'y oppose » : sans date lisible, un filtre de dates laisserait tout passer.
 */
function isReadable(m: RawMessage): boolean {
  return isId(m.id) && isId(m.channel_id) && isId(m.author?.id) && typeof m.type === 'number'
    && typeof m.content === 'string' && Array.isArray(m.attachments) && typeof m.pinned === 'boolean'
    && Number.isFinite(Date.parse(m.timestamp));
}

function zonesOf(f: CleanupFilters): SelectionZone[] {
  const zones: SelectionZone[] = [];
  if (f.afterMs !== undefined || f.beforeMs !== undefined) {
    zones.push({
      kind: 'period',
      ...(f.afterMs !== undefined && { afterMs: f.afterMs }),
      ...(f.beforeMs !== undefined && { beforeMs: f.beforeMs }),
    });
  }
  if (f.keyword !== undefined) zones.push({ kind: 'content', query: f.keyword });
  if (f.hasAttachment) zones.push({ kind: 'attachment' });
  if (f.hasLink) zones.push({ kind: 'link' });
  return zones;
}

type JobRules = Pick<CleanupJob, 'action' | 'accountId' | 'scope' | 'filters' | 'walk' | 'messageIds'>;

/**
 * LA règle : ce message peut-il être touché par ce ménage ? Null = oui.
 * `unreact` ne regarde pas l'auteur (la route `@me` ne retire que sa propre
 * réaction, sur le message de n'importe qui).
 */
export function verdict(job: JobRules, m: RawMessage): SkipReason | null {
  if (!isReadable(m)) return 'unreadable';
  if (job.action !== 'unreact') {
    if (m.author.id !== job.accountId || m.webhook_id) return 'not-mine';
    if (!USER_MESSAGE_TYPES.has(m.type)) return 'system';
  }
  const channels = job.scope.channels === 'all' ? job.walk : job.scope.channels;
  if (channels && !channels.some((c) => c.id === m.channel_id)) return 'elsewhere';
  if (job.messageIds && !job.messageIds.includes(m.id)) return 'elsewhere';
  if (job.filters.keepPinned !== false && m.pinned) return 'pinned';
  if (!messageMatchesZones(m, zonesOf(job.filters), m.channel_id, 'all')) return 'filtered';
  if (job.action === 'edit' && !m.content.trim()) return 'no-text';
  return null;
}

export function sampleOf(m: RawMessage, channelName: string | null, emoji?: RawEmoji): CleanupSample {
  return {
    channelId: m.channel_id,
    channelName,
    messageId: m.id,
    timestampMs: Date.parse(m.timestamp),
    text: m.content.length > SAMPLE_TEXT ? `${m.content.slice(0, SAMPLE_TEXT)}…` : m.content,
    attachments: m.attachments.length,
    ...(emoji && { emoji }),
  };
}

/** Les dix premiers trouvés, puis les dix derniers : les deux bouts de la période, là où une erreur de date se voit. */
export function addSample(sample: CleanupSample[], next: CleanupSample): void {
  if (sample.length >= SAMPLE_SIZE) sample.splice(SAMPLE_SIZE / 2, 1);
  sample.push(next);
}

export const processedOf = (c: CleanupCounts): number => c.done + c.gone + c.refused + c.failed + c.spared;

const DISCORD_EPOCH = 1_420_070_400_000n;

/** Premier id possible à cet instant (les ids Discord portent leur date). */
export function snowflakeAt(ms: number): Snowflake {
  const since = BigInt(Math.floor(ms)) - DISCORD_EPOCH;
  return (since > 0n ? since << 22n : 0n).toString();
}

/** Compare deux ids sans perdre de précision. */
export const isOlder = (a: Snowflake, b: Snowflake): boolean => BigInt(a) < BigInt(b);
export const nextId = (id: Snowflake): Snowflake => (BigInt(id) + 1n).toString();

const mean = ([lo, hi]: MsRange): number => (lo + hi) / 2;
/** Résultats par page de recherche. */
export const SEARCH_PAGE = 25;

/** Durée de ce qui reste : délais, relectures avant d'agir, pauses longues et plafond de session. */
export function estimateMs(job: Pick<CleanupJob, 'action' | 'counts' | 'pages'>, mode: PaceMode): number {
  const remaining = job.counts.found - processedOf(job.counts);
  if (remaining <= 0) return 0;
  const p = PACE_PROFILES[mode];
  const checks = Math.ceil((job.pages * remaining) / job.counts.found);
  const active = remaining * mean(p.delays.delete)
    + checks * mean(p.delays[job.action === 'unreact' ? 'read' : 'search']);
  const rests = Math.floor(active / mean(p.activeSpan)) * mean(p.restSpan);
  const caps = Math.floor((remaining + checks) / p.sessionBudget) * p.budgetRestMs;
  return Math.round(active + rests + caps);
}
