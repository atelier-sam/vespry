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
  async estimate(): Promise<number | null> { return 12_480; },
  async listRuns(): Promise<unknown[]> { return []; },
  async deleteRun(): Promise<void> {},
  async preview(): Promise<RawMessage[]> { return DEMO.messages.slice().reverse(); },
  async enqueue(): Promise<void> {},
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
