/**
 * Harnais de captures d'écran pour le store.
 *
 * Monte le VRAI overlay Vespry (`openOverlay`) avec un contrôleur factice
 * alimenté par la conversation de démonstration du site (scripts/demo/). Aucune session Discord, aucun serveur
 * privé, aucun appel réseau de données : le rendu est fidèle au pixel à ce
 * qu'un utilisateur voit, sans fuite.
 *
 * Le backdrop de l'overlay étant OPAQUE (`.v-backdrop` masque entièrement la
 * page), il n'y a pas besoin de reconstituer Discord derrière — la capture
 * montre exactement l'expérience réelle.
 *
 * Piloté ensuite par Playwright (`capture.mjs`), qui clique/saisit pour
 * atteindre chaque état (focus salon, filtres, multi-sélection, export
 * terminé) puis capture en 1280×800.
 */
import { openOverlay } from '../../src/content/overlay/mount';
import { demo, GUILD_ID, GUILDS } from '../demo/conversation';
import type { RawChannel, RawMessage } from '../../src/engine/types';
import { ChannelType } from '../../src/engine/types';
import { t } from '../../src/ui/i18n';
import { formatMegabytes } from '../../src/ui/locale-format';
import type { QueueItemView } from '../../src/messaging';
import type { DonorFeed } from '../../src/donors';

/* ── Langue de la démo ────────────────────────────────────────────────
 * Les captures existent en français et en anglais (capture.mjs <locale>) :
 * la conversation de démo suit la langue de l'interface, sinon une capture
 * anglaise montrerait des messages en français. */
const FR = (navigator.language || 'en').toLowerCase().startsWith('fr');
const tr = (fr: string, en: string): string => (FR ? fr : en);
/** Ligne de journal de démo : heure fixe (captures reproductibles), texte réel. */
const demoLog = (time: string, key: string, params: Record<string, string | number>): string =>
  `${time}  ${t(key, params)}`;

/* ── Serveurs, conversation et médias : ceux du site (scripts/demo/) ──────
 * Les adresses CDN sont servies depuis scripts/demo/media par capture.mjs. */

const DEMO = demo(FR);

/* ── Salons du serveur actif (catégories + salons texte) ──────────────── */

function chan(
  id: string,
  name: string,
  position: number,
  type: ChannelType = ChannelType.GUILD_TEXT,
  parent_id: string | null = null,
): RawChannel {
  return { id, type, name, position, parent_id, guild_id: GUILD_ID };
}

const CHANNELS_BY_GUILD: Record<string, RawChannel[]> = {
  [GUILD_ID]: [
    chan('300000000000000000', tr('annonces', 'announcements'), 0, ChannelType.GUILD_ANNOUNCEMENT),
    chan('310000000000000000', tr('LE JEU', 'THE GAME'), 1, ChannelType.GUILD_CATEGORY),
    chan('300000000000000001', tr('croquis', 'sketches'), 2, ChannelType.GUILD_TEXT, '310000000000000000'),
    chan('300000000000000002', tr('animation', 'animation'), 3, ChannelType.GUILD_TEXT, '310000000000000000'),
    chan('300000000000000003', tr('musique', 'music'), 4, ChannelType.GUILD_TEXT, '310000000000000000'),
    chan('300000000000000009', tr('retours-joueurs', 'player-feedback'), 5, ChannelType.GUILD_FORUM, '310000000000000000'),
    chan('320000000000000000', tr('LE STUDIO', 'THE STUDIO'), 6, ChannelType.GUILD_CATEGORY),
    chan('300000000000000004', tr('général', 'general'), 7, ChannelType.GUILD_TEXT, '320000000000000000'),
    chan('300000000000000005', tr('planning', 'schedule'), 8, ChannelType.GUILD_TEXT, '320000000000000000'),
    chan('300000000000000006', 'versions', 9, ChannelType.GUILD_TEXT, '320000000000000000'),
    chan('330000000000000000', tr('PAUSE', 'BREAK ROOM'), 10, ChannelType.GUILD_CATEGORY),
    chan('300000000000000007', tr('photos-de-chats', 'cat-pictures'), 11, ChannelType.GUILD_TEXT, '330000000000000000'),
    chan('300000000000000008', tr('jeux-du-soir', 'game-night'), 12, ChannelType.GUILD_TEXT, '330000000000000000'),
  ],
};
function channelsFor(guildId: string): RawChannel[] {
  return CHANNELS_BY_GUILD[guildId] ?? CHANNELS_BY_GUILD[GUILD_ID]!;
}

/* ── Mur des soutiens ─────────────────────────────────────────────────
 * VIDE, comme en vrai à ce jour : ces captures vont sur les stores et le
 * README, un mur peuplé de noms inventés y serait trompeur. Le footer montre
 * alors l'invitation « Sois le tout premier… ». */

const DONORS: DonorFeed = { total: 0, weekCount: 0, nextMilestone: null, recent: [] };

/* ── File d'export : un run TERMINÉ (pour export-done) ────────────────── */

const QUEUE: QueueItemView[] = [
  {
    runId: 'run_demo_done',
    guildName: 'Studio Kitsune',
    status: 'completed',
    triggeredBy: 'user',
    channelsTotal: 9,
    channelsDone: 9,
    messages: 12_480,
    waiting: null,
    etaMs: null,
    estimatedMessages: 12_480,
    assetsByKind: { image: 312, video: 18, audio: 24, file: 41 },
    reactions: 1_894,
    // Mêmes clés et mêmes formats que le journal réel (controller.ts,
    // journal()) : la capture montre ce que l'utilisateur lira, dans sa langue.
    log: [
      demoLog('09:10:02', 'log.channel_start', { channel: tr('croquis', 'sketches') }),
      demoLog('09:10:04', 'log.batch', { channel: tr('croquis', 'sketches'), count: 100 }),
      demoLog('09:10:09', 'log.media', { channel: tr('croquis', 'sketches'), kind: t('stat.images'), count: 12 }),
      demoLog('09:10:21', 'log.channel_done', { channel: tr('croquis', 'sketches'), total: 1204 }),
      demoLog('09:11:33', 'log.channel_start', { channel: tr('général', 'general') }),
      demoLog('09:13:50', 'log.channel_done', { channel: tr('général', 'general'), total: 6902 }),
      demoLog('09:15:12', 'log.channel_done', { channel: tr('planning', 'schedule'), total: 4374 }),
      demoLog('09:15:40', 'log.package_ready', { size: formatMegabytes(184_600_000) }),
    ],
    zipReady: true,
  },
];

/* ── Scène « discret » (?scene=discret) : run arrêté net par Discord ────
 * Sert aux captures de revue du chantier export discret (capture-discret.mjs),
 * jamais aux captures du store (capture.mjs charge la page sans paramètre). */

const SCENE = new URLSearchParams(location.search).get('scene');
// Export en cours (capture-ecran.mjs) : temps restant et raison de l'attente.
if (SCENE === 'encours') {
  QUEUE.splice(0, QUEUE.length, {
    ...QUEUE[0]!, runId: 'run_demo_running', status: 'in_progress', channelsTotal: 1, channelsDone: 0,
    messages: 3_100, estimatedMessages: 12_480, etaMs: 4 * 60_000, waiting: 'pace', zipReady: false,
  });
}
if (SCENE === 'discret') {
  QUEUE.unshift({
    runId: 'run_demo_stopped',
    guildName: 'Night Owls',
    status: 'paused',
    triggeredBy: 'user',
    channelsTotal: 6,
    channelsDone: 2,
    messages: 3_120,
    waiting: null,
    etaMs: null,
    estimatedMessages: 9_400,
    assetsByKind: { image: 88, video: 3, audio: 0, file: 9 },
    reactions: 0,
    log: [
      '10:02:11  → #sorties…',
      '10:04:40  ✓ #sorties — 1 902 msg',
      '10:05:02  → #matos…',
      '10:06:31  ⏸ Discord a refusé une requête (vérification ou blocage)',
    ],
    zipReady: false,
    stopReason: 'refused',
  });
}

/* ── Scène « film » (?scene=film) : prises de vue de la vidéo ───────────
 * File VIDE au départ ; `enqueue()` y ajoute un run « Studio Kitsune » que
 * Playwright fait avancer pas à pas (`window.__film`, voir video/capture/).
 * Les lignes de journal sont celles du moteur réel (mêmes clés i18n).
 * Jamais utilisée par capture.mjs. */

const FILM = SCENE === 'film';
const FILM_CHANNELS = [
  { name: tr('croquis', 'sketches'), total: 1_204 },
  { name: 'animation', total: 2_310 },
  { name: tr('musique', 'music'), total: 2_486 },
  { name: tr('général', 'general'), total: 6_480 },
];
const FILM_TOTAL = FILM_CHANNELS.reduce((n, c) => n + c.total, 0); // 12 480
const FILM_START_S = 9 * 3600 + 10 * 60; // 09:10:00, horloge du journal (fixe : prises reproductibles)

interface FilmState { messages: number; channelsDone: number; log: string[]; clock: number; started: boolean }
const film: FilmState = { messages: 0, channelsDone: 0, log: [], clock: FILM_START_S, started: false };

function filmStamp(advanceS: number): string {
  film.clock += advanceS;
  const s = film.clock;
  const p = (n: number): string => String(Math.floor(n)).padStart(2, '0');
  return `${p(s / 3600)}:${p((s % 3600) / 60)}:${p(s % 60)}`;
}
function filmLine(key: string, params: Record<string, string | number>, advanceS = 2): void {
  film.log.push(demoLog(filmStamp(advanceS), key, params));
}
/** Remplace le run unique de la file (nouvel objet : l'overlay le voit changer) et prévient les abonnés. */
function filmPublish(patch: Partial<QueueItemView>): void {
  const cur = QUEUE[0];
  const base: QueueItemView = cur ?? {
    runId: 'run_demo_film', guildName: 'Studio Kitsune', status: 'in_progress', triggeredBy: 'user',
    channelsTotal: FILM_CHANNELS.length, channelsDone: 0, messages: 0, waiting: null, etaMs: null,
    estimatedMessages: FILM_TOTAL, assetsByKind: { image: 0, video: 0, audio: 0, file: 0 }, reactions: 0,
    log: [], zipReady: false, zipPacking: false,
  };
  QUEUE.splice(0, QUEUE.length, { ...base, ...patch, log: film.log.slice() });
  for (const l of listeners) l();
}
/** Avance le run de démonstration jusqu'à `messages` messages et `channelsDone` salons finis. */
function filmProgress(messages: number, channelsDone: number): void {
  if (!film.started) { film.started = true; filmLine('log.channel_start', { channel: FILM_CHANNELS[0]!.name }, 0); }
  const delta = Math.max(0, messages - film.messages);
  if (delta > 0 && film.channelsDone < FILM_CHANNELS.length) {
    // Des lots de ~100 messages, comme le moteur ; au plus six lignes par pas pour garder le journal lisible.
    const lines = Math.min(6, Math.max(1, Math.round(delta / 100)));
    for (let i = 0; i < lines; i += 1) {
      filmLine('log.batch', { channel: FILM_CHANNELS[Math.min(film.channelsDone, 3)]!.name, count: Math.round(delta / lines) });
    }
  }
  while (film.channelsDone < channelsDone && film.channelsDone < FILM_CHANNELS.length) {
    const c = FILM_CHANNELS[film.channelsDone]!;
    filmLine('log.channel_done', { channel: c.name, total: c.total });
    film.channelsDone += 1;
    const next = FILM_CHANNELS[film.channelsDone];
    if (next) filmLine('log.channel_start', { channel: next.name });
  }
  film.messages = messages;
  const ratio = messages / FILM_TOTAL;
  filmPublish({
    status: 'in_progress', messages, channelsDone: film.channelsDone, etaMs: Math.round((1 - ratio) * 9 * 60_000),
    assetsByKind: { image: Math.round(312 * ratio), video: Math.round(18 * ratio), audio: Math.round(24 * ratio), file: Math.round(41 * ratio) },
    reactions: Math.round(1_894 * ratio), zipReady: false,
  });
}
function filmReopen(): void {
  filmLine('log.tab_reopened', {}, 4);
  filmLine('log.resumed', {}, 1);
  filmPublish({ status: 'in_progress' });
}
function filmFinish(): void {
  filmProgress(FILM_TOTAL, FILM_CHANNELS.length);
  filmLine('log.package_ready', { size: formatMegabytes(48_000_000) }, 6);
  filmPublish({ status: 'completed', channelsDone: FILM_CHANNELS.length, messages: FILM_TOTAL, etaMs: null, zipReady: true });
}

if (FILM) {
  QUEUE.splice(0, QUEUE.length); // file vide au départ
  // Les mentions légales de premier lancement ne font pas partie des prises.
  (window as unknown as { __film: unknown }).__film = {
    progress: filmProgress, reopen: filmReopen, finish: filmFinish,
  };
}

// L'avertissement du premier export bloquerait le lancement ; seule la scène « discret » le photographie.
if (SCENE !== 'discret') void chrome.storage.local.set({ 'vespry.tosAcked': true });

/* ── Contrôleur factice : même surface que RemoteController ────────────── */

const noop = (): void => {};
const listeners = new Set<() => void>();
const FakeController = {
  ready: true,
  error: null as string | null,
  halt: null,
  guilds: GUILDS,
  queue: QUEUE,
  purgeQueue: [] as unknown[],
  cleanups: [] as unknown[],
  pace: 'discreet' as 'discreet' | 'normal',
  async setPace(mode: 'discreet' | 'normal'): Promise<boolean> {
    FakeController.pace = mode;
    for (const l of listeners) l();
    return true;
  },
  subscribe(cb: () => void): () => void {
    listeners.add(cb);
    return () => { listeners.delete(cb); };
  },
  async init(): Promise<void> {},
  async loadChannels(guildId: string): Promise<RawChannel[]> { return channelsFor(guildId); },
  // Scène film : le moteur réel rend { total, stop } ; la page normale garde sa réponse historique.
  async estimate(): Promise<unknown> { return { total: 9_000, stop: null }; },
  async listRuns(): Promise<unknown[]> { return [{ guildId: GUILD_ID, origin: 'schedule', status: 'completed', messageCount: 42, updatedAt: Date.now() }]; },
  async deleteRun(): Promise<void> {},
  async preview(): Promise<RawMessage[]> { return DEMO.messages.slice().reverse(); },
  async enqueue(): Promise<void> {
    if (!FILM) return;
    // Scène film : le lancement crée le run, que Playwright fera avancer.
    film.messages = 0; film.channelsDone = 0; film.log = []; film.clock = FILM_START_S; film.started = false;
    QUEUE.splice(0, QUEUE.length);
    filmPublish({ status: 'in_progress', messages: 0, channelsDone: 0 });
    filmProgress(0, 0);
  },
  async getDonors(): Promise<DonorFeed | null> { return DONORS; },
  async startCheckout(): Promise<string | null> { return null; },
  resume: noop,
  downloadZip: noop,
  async purge(): Promise<string | null> { return null; },
  destroy: noop,
};

/* ── Montage ──────────────────────────────────────────────────────────── */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
openOverlay(FakeController as any);
// Signal pour Playwright : l'overlay est monté.
(window as unknown as { __harnessReady: boolean }).__harnessReady = true;
