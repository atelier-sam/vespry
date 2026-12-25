/**
 * Types du domaine Discord + types internes Vespry.
 *
 * Les types `Raw*` reflètent la forme JSON renvoyée par l'API Discord v10
 * (snake_case). On ne type QUE les champs qu'on consomme à l'écran ou dans
 * les rendus (HTML/TXT/CSV). Mais le runtime JS ne déclare rien : tous les
 * champs reçus de Discord sont conservés tels quels jusque dans le JSON
 * exporté — c'est la garantie de FORWARD-COMPATIBILITÉ. Si Discord ajoute
 * un champ demain, on ne l'affichera pas (on ne sait pas comment), mais il
 * sera intégralement préservé dans le JSON pour analyse a posteriori.
 *
 * Vérification : `packager.test.ts` → "préserve les champs Discord inconnus".
 */

export type Snowflake = string;

// --- Formes brutes de l'API Discord ---

export interface RawUser {
  id: Snowflake;
  username: string;
  global_name?: string | null;
  discriminator?: string;
  avatar?: string | null;
  bot?: boolean;
}

export interface RawGuild {
  id: Snowflake;
  name: string;
  icon?: string | null;
}

/** Types de salon Discord pertinents pour l'export. */
export enum ChannelType {
  GUILD_TEXT = 0,
  DM = 1,
  GUILD_VOICE = 2,
  GROUP_DM = 3,
  GUILD_CATEGORY = 4,
  GUILD_ANNOUNCEMENT = 5,
  ANNOUNCEMENT_THREAD = 10,
  PUBLIC_THREAD = 11,
  PRIVATE_THREAD = 12,
  GUILD_FORUM = 15,
}

export interface RawChannel {
  id: Snowflake;
  type: ChannelType;
  name?: string | null;
  topic?: string | null;
  parent_id?: Snowflake | null;
  position?: number;
  guild_id?: Snowflake;
  /** Fils : nombre de messages annoncé par Discord. */
  message_count?: number;
  /** Présent sur les DM / group DM. */
  recipients?: RawUser[];
  /**
   * Id du dernier message posté dans le salon. Présent sur `GET /channels/{id}`
   * (mais pas toujours dans `GET /guilds/{id}/channels`). Sert au pré-comptage
   * en dichotomie côté `ExportRunner.countChannelMessages` pour borner la
   * recherche temporelle quand `total_results` est plafonné à 8000.
   */
  last_message_id?: Snowflake | null;
}

export interface RawAttachment {
  id: Snowflake;
  filename: string;
  size: number;
  url: string;
  proxy_url: string;
  content_type?: string;
  width?: number;
  height?: number;
  /** Texte alternatif (accessibilité). */
  description?: string;
  /** Messages vocaux : durée en secondes. */
  duration_secs?: number;
  /** Messages vocaux : forme d'onde encodée (base64). */
  waveform?: string;
}

export interface RawEmbedMedia {
  url?: string;
  proxy_url?: string;
  width?: number;
  height?: number;
}

export interface RawEmbedAuthor {
  name?: string;
  url?: string;
  icon_url?: string;
  proxy_icon_url?: string;
}

export interface RawEmbedFooter {
  text?: string;
  icon_url?: string;
  proxy_icon_url?: string;
}

export interface RawEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface RawEmbedProvider {
  name?: string;
  url?: string;
}

export interface RawEmbed {
  type?: string;
  title?: string;
  description?: string;
  url?: string;
  timestamp?: string;
  color?: number;
  thumbnail?: RawEmbedMedia;
  image?: RawEmbedMedia;
  video?: RawEmbedMedia;
  /** Ajouté par Discord à l'automne 2026. */
  audio?: RawEmbedMedia;
  author?: RawEmbedAuthor;
  footer?: RawEmbedFooter;
  fields?: RawEmbedField[];
  provider?: RawEmbedProvider;
}

export interface RawMessageReference {
  /** 0 = Reply (défaut), 1 = Forward. */
  type?: number;
  message_id?: Snowflake;
  channel_id?: Snowflake;
  guild_id?: Snowflake;
}

export interface RawEmoji {
  id: Snowflake | null;
  name: string | null;
  animated?: boolean;
}

export interface RawReaction {
  count: number;
  /** Détail normal vs « super-réactions » (burst). */
  count_details?: { normal: number; burst: number };
  emoji: RawEmoji;
  /** Le compte connecté a réagi avec cet emoji (réaction normale). */
  me?: boolean;
  /** Le compte connecté a posé une super-réaction. */
  me_burst?: boolean;
  /**
   * Utilisateurs ayant réagi avec cet emoji. Vide par défaut — rempli
   * seulement si `ExportOptions.includeReactionUsers` est activé (coûteux :
   * un appel API par emoji).
   */
  users?: RawUser[];
}

/**
 * Composant interactif Discord (bouton, menu, etc.). Forme générique :
 * Discord ajoute régulièrement de nouveaux types, on type ce qu'on rend.
 *  - 1  = ActionRow (conteneur d'enfants)
 *  - 2  = Button (label, url, style)
 *  - 3..8 = Select / String / User / Role / Mentionable / Channel
 *  - 4  = TextInput (rare, dans des modales)
 */
export interface RawComponent {
  type: number;
  /** ActionRow : enfants ; SelectMenu : options ; bouton/menu : ignoré. */
  components?: RawComponent[];
  label?: string;
  /** Action de menu (26) : sous-titre. */
  description?: string;
  url?: string;
  /** Lien externe : 5 pour un bouton, 3 pour une action de menu. */
  style?: number;
  disabled?: boolean;
  placeholder?: string;
  emoji?: { name?: string };
  /** Options pour les select menus statiques. */
  options?: { label: string; description?: string }[];
  /** Composants V2 : texte (10), média (11), galerie (12), fichier (13). */
  content?: string;
  media?: RawEmbedMedia;
  /** Galerie (12) : `media`. Bloc repliable (24) : `label`, `description`, `components`. */
  items?: {
    media?: RawEmbedMedia;
    description?: string;
    label?: string;
    components?: RawComponent[];
  }[];
  /** Menu « … » (25) : groupes d'actions (26). */
  groups?: { label?: string; components?: RawComponent[] }[];
  file?: RawEmbedMedia;
  name?: string;
  /** Section (9) : image ou bouton posé à côté du texte. */
  accessory?: RawComponent;
  /** Conteneur (17) : couleur de la barre. */
  accent_color?: number | null;
}

/** Une réponse à un sondage Discord (option proposée). */
export interface RawPollAnswer {
  answer_id: number;
  poll_media: { text?: string; emoji?: { name?: string; id?: string | null } };
}

/** Résultats d'un sondage (si déjà votés). */
export interface RawPollResults {
  is_finalized?: boolean;
  answer_counts?: { id: number; count: number; me_voted?: boolean }[];
}

/** Sondage Discord (feature « Polls »). */
export interface RawPoll {
  question: { text?: string };
  answers: RawPollAnswer[];
  expiry?: string | null;
  allow_multiselect?: boolean;
  layout_type?: number;
  results?: RawPollResults;
}

export interface RawMessage {
  id: Snowflake;
  type: number;
  channel_id: Snowflake;
  author: RawUser;
  content: string;
  timestamp: string;
  edited_timestamp?: string | null;
  pinned?: boolean;
  tts?: boolean;
  flags?: number;
  webhook_id?: Snowflake;
  attachments: RawAttachment[];
  embeds: RawEmbed[];
  reactions?: RawReaction[];
  mentions?: RawUser[];
  mention_roles?: Snowflake[];
  mention_everyone?: boolean;
  message_reference?: RawMessageReference;
  referenced_message?: RawMessage | null;
  /** Message transféré : le contenu d'origine est ici, `content` est vide. */
  message_snapshots?: { message: Partial<RawMessage> }[];
  sticker_items?: { id: Snowflake; name: string; format_type: number }[];
  /** Thread démarré depuis ce message — sert à découvrir les fils. */
  thread?: RawChannel;
  /** Composants interactifs (boutons, menus). Forme libre, conservée telle quelle. */
  components?: RawComponent[];
  /** Sondage Discord attaché. */
  poll?: RawPoll;
  /** Données d'appel (DM vocaux). */
  call?: { participants: Snowflake[]; ended_timestamp?: string | null };
}

/** Réponse de GET /channels/{id}/threads/search (recherche de fils du client). */
export interface ThreadSearchResponse {
  threads: RawChannel[];
  has_more?: boolean;
}

/**
 * Réponse de `messages/search`. En 202, l'index n'est pas prêt : le corps ne
 * porte que `code` (110000) et `retry_after`.
 */
export interface MessageSearchResponse {
  /** Un tableau par résultat (l'ancien contexte autour du message). Sans `reactions`. */
  messages?: RawMessage[][];
  total_results?: number;
  /** Index historique encore en construction : le total est incomplet. */
  doing_deep_historical_index?: boolean;
  threads?: RawChannel[];
  code?: number;
  retry_after?: number;
}

// --- Erreurs ---

export type DiscordErrorKind =
  | 'auth'
  | 'forbidden'
  | 'not_found'
  | 'network'
  | 'unknown'
  /** Discord a refusé (403 hors accès manquant, captcha, pas de réponse). */
  | 'refused'
  /** Réponse d'erreur non-JSON : page de protection anti-robot. */
  | 'blocked'
  /** 429 long ou répété. */
  | 'rate-limited'
  /** Aucun onglet discord.com prêt à émettre. */
  | 'no-tab'
  /** Onglet ouvert mais client Discord pas encore prêt. */
  | 'no-client';

/**
 * Erreurs qui imposent l'ARRÊT du run (mis en pause, reprenable) : on ne
 * relance pas, on ne les avale pas. `auth` en fait partie depuis toujours.
 */
const STOP_KINDS: ReadonlySet<DiscordErrorKind> = new Set([
  'auth', 'refused', 'blocked', 'rate-limited', 'no-tab', 'no-client',
]);

/** Reprise automatique possible dès qu'un onglet Discord est prêt. */
const AUTO_RESUME_KINDS: ReadonlySet<DiscordErrorKind> = new Set(['no-tab', 'no-client']);

export class DiscordApiError extends Error {
  constructor(
    public readonly kind: DiscordErrorKind,
    public readonly status: number,
    message: string,
    /** Code d'erreur Discord (`50083` = fil archivé…), s'il y en avait un. */
    public readonly code: number | null = null,
  ) {
    super(message);
    this.name = 'DiscordApiError';
  }
}

export function isStopError(e: unknown): e is DiscordApiError {
  return e instanceof DiscordApiError && STOP_KINDS.has(e.kind);
}

/** Raison d'arrêt net d'un run ou d'une purge (cf. `STOP_KINDS`). */
export type StopKind = 'auth' | 'refused' | 'blocked' | 'rate-limited' | 'no-tab' | 'no-client';

/**
 * Message affiché pour un arrêt net. Le moteur ne relance jamais seul après
 * `refused` / `blocked` / `rate-limited` : Discord vient de dire non, insister
 * est exactement ce qui fait sanctionner un compte.
 */
export function stopMessage(kind: DiscordErrorKind): string {
  switch (kind) {
    case 'auth':
      return 'Session Discord expirée — reconnecte-toi puis reprends';
    case 'refused':
      return 'Discord a refusé une requête (vérification ou blocage) — attends quelques heures avant de reprendre';
    case 'blocked':
      return 'Discord a renvoyé une page de protection — attends quelques heures avant de reprendre';
    case 'rate-limited':
      return 'Discord demande de ralentir — attends au moins une heure avant de reprendre';
    case 'no-tab':
      return 'Ouvre Discord dans un onglet pour continuer — reprise automatique';
    case 'no-client':
      return 'Discord n\'a pas fini de charger — reprise automatique';
    default:
      return 'Arrêt';
  }
}

/**
 * Refus venus de Discord lui-même (session, refus, page de protection,
 * débit) : ils VERROUILLENT le client API. Plus aucune requête ne part, pour
 * aucune tâche (export, purge, pré-comptage, fils), jusqu'à un geste explicite
 * de l'utilisateur. `no-tab` / `no-client` n'en font pas partie : ce sont des
 * pannes locales, rien n'a été refusé.
 */
const LATCH_KINDS: ReadonlySet<DiscordErrorKind> = new Set([
  'auth', 'refused', 'blocked', 'rate-limited',
]);

export function isLatchingStop(e: unknown): e is DiscordApiError {
  return e instanceof DiscordApiError && LATCH_KINDS.has(e.kind);
}

export function isAutoResumable(e: unknown): boolean {
  return e instanceof DiscordApiError && AUTO_RESUME_KINDS.has(e.kind);
}
