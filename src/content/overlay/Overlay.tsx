/**
 * Overlay Vespry — UI Preact injectée dans la page Discord (Shadow DOM).
 *
 * Header de confirmation · rail serveurs · liste salons sélectionnable ·
 * personnalisation du salon · file d'export avec détails (stats + console).
 * Toutes les chaînes passent par i18n (`t`).
 */
import { type ComponentChildren, type JSX } from 'preact';
import { useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'preact/hooks';
import {
  ALL_FORMATS,
  ALL_MEDIA,
  DEFAULT_FORMATS,
  PARTITION_SIZES,
  messageMatchesZones,
  type ExportFormat,
  type MediaSelection,
  type SelectionZone,
  type ZoneMode,
} from '../../engine/checkpoint-types';

/** Zones-drapeaux : un critère booléen, sans champ de saisie. */
type FlagKind =
  | 'pinned' | 'attachment' | 'image' | 'video'
  | 'audio' | 'sticker' | 'link' | 'embed';

/** Drapeaux proposés, dans l'ordre d'affichage. */
const FLAG_KINDS: FlagKind[] = [
  'pinned', 'attachment', 'image', 'video', 'audio', 'sticker', 'link', 'embed',
];

/** Signature stable d'une zone — clé du jeu des zones inversées. */
function zoneSig(z: SelectionZone): string {
  return z.kind === 'manual' ? `manual:${z.channelId}` : z.kind;
}
import {
  ChannelType,
  type RawAttachment,
  type RawChannel,
  type RawComponent,
  type RawEmbed,
  type RawGuild,
  type RawMessage,
  type RawPoll,
  type RawReaction,
  type RawUser,
} from '../../engine/types';
import { snapshotsOf } from '../../engine/message-parts';
import type { EnqueueExtras, QueueItemView } from '../../messaging';
import type { RemoteController } from '../../ui/remote-controller';
import { BackupView, HourSelect, Segmented, defaultHourUtc, useSchedule } from './BackupView';
import { CleanupPanes } from './CleanupPanes';
import { saveSchedule, type ScheduleFrequency, type ScheduledExport } from '../../engine/scheduler';
import { SettingsGroup } from './SettingsGroup';
import { useWindowSize } from './window-size';
import { PurgeModal } from './PurgeModal';
import { PaceSetting } from './PaceSetting';
import { FilenameTemplateField } from './FilenameTemplateField';
import { PasswordSection } from './PasswordSection';
import { createLatestGate, nextLaunchStep } from './launch-guards';
import { HelpTip } from '../../ui/HelpTip';
import { formatRelativePast } from '../../ui/relative-time';
import {
  DEFAULT_ZIP_TEMPLATE,
  backupZipName,
  loadZipTemplate,
  renderZipFilename,
} from '../../ui/zip-filename';
import { currentLocale, t } from '../../ui/i18n';
import { REVIEW_KEY, REVIEW_URLS, detectStoreBrowser, parseReviewState, shouldAskReview } from '../../ui/review';
import { formatDate, formatEuros, formatMessageTime } from '../../ui/locale-format';
import {
  humanize, renderInlineHtml, stripMarks,
  type MentionLabels, type ResolvedMentions,
} from '../../ui/markdown';
import { getVersion } from '../../version';
import { reportProblem, type ReportOutcome } from '../../diagnostics';
import {
  isSchemaReportEnabled, setSchemaReportEnabled,
} from '../../engine/schema-report';
import { loadCredits, type Credits } from '../../credits';
import type { Donor, DonorFeed } from '../../donors';
import {
  getThemePref,
  nextThemePref,
  resolveTheme,
  setThemePref,
  type ThemePref,
} from '../../ui/theme-pref';
import {
  IconMoon, IconSun, IconAuto, IconHeart, IconMail, IconCheck, IconMinus,
  IconChevronDown, IconChevronRight, IconClose, IconMinimize, IconExpand,
  IconDownload, IconGitHub, IconSparkle, OwlMark,
} from '../../ui/icons';

/** Icône du thème courant (cyclé sombre → clair → auto). */
function ThemeIcon({ pref }: { pref: ThemePref }): JSX.Element {
  if (pref === 'dark') return <IconMoon />;
  if (pref === 'light') return <IconSun />;
  return <IconAuto />;
}

/** URL de l'icône d'un serveur Discord (CDN), ou null s'il n'en a pas. */
function guildIconUrl(g: RawGuild): string | null {
  if (!g.icon) return null;
  const ext = g.icon.startsWith('a_') ? 'gif' : 'png';
  return `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.${ext}?size=64`;
}

/** Libellé brut d'une zone (sans le préfixe de négation). */
function zoneCoreLabel(z: SelectionZone, channels: RawChannel[]): string {
  const fmt = (ms?: number): string =>
    ms === undefined ? '…' : formatDate(ms);
  // Séparateur « libellé : valeur » porté par la clé : le français garde son
  // espace avant les deux-points, le japonais et le chinois leur « ： ».
  const labeled = (label: string, value: string): string => t('zone.labeled', { label, value });
  switch (z.kind) {
    case 'period': return `${t('zone.period')} ${fmt(z.afterMs)} → ${fmt(z.beforeMs)}`;
    case 'author': return labeled(t('zone.author'), z.query);
    case 'content': return labeled(t('zone.keyword'), z.query);
    case 'mention': return labeled(t('zone.mention'), z.query);
    case 'pinned': return t('zone.pinned');
    case 'attachment': return t('zone.attachment');
    case 'image': return t('zone.image');
    case 'video': return t('zone.video');
    case 'audio': return t('zone.audio');
    case 'sticker': return t('zone.sticker');
    case 'embed': return t('zone.embed');
    case 'link': return t('zone.link');
    case 'manual': {
      const name = channels.find((c) => c.id === z.channelId)?.name ?? '?';
      return t('zone.manual', { n: z.ids.length, channel: name });
    }
  }
}

/** Libellé d'une zone pour le récapitulatif, préfixé « NON » si inversée. */
function zoneLabel(z: SelectionZone, channels: RawChannel[]): string {
  const core = zoneCoreLabel(z, channels);
  return z.negate ? `${t('zone.not')} ${core}` : core;
}

/**
 * Ligne case à cocher + libellé (options, filtres booléens).
 *
 * Optionnellement, une pastille `?` d'aide est rendue à droite du libellé
 * si `help` est fourni (cf. HelpTip). Le clic sur la pastille ne propage
 * pas au toggle (HelpTip stopPropagation ses events).
 */
function CheckRow({
  on,
  onToggle,
  label,
  help,
}: {
  on: boolean;
  onToggle: () => void;
  label: string;
  help?: string;
}): JSX.Element {
  return (
    <div class="v-checkrow" onClick={onToggle}>
      <span class={`v-cbx ${on ? 'on' : ''}`}>{on ? <IconCheck /> : null}</span>
      <span>{label}</span>
      {help ? <HelpTip text={help} /> : null}
    </div>
  );
}

const EXPORTABLE = new Set<number>([
  ChannelType.GUILD_TEXT,
  ChannelType.GUILD_ANNOUNCEMENT,
  ChannelType.GUILD_FORUM,
  ChannelType.GUILD_VOICE, // chat texte associé au salon vocal
  ChannelType.DM,
  ChannelType.GROUP_DM,
]);

/** Identifiant synthétique de la « zone » messages privés dans le rail. */
const DM_ZONE = '@me';

const MEDIA_KEYS: (keyof MediaSelection)[] = ['images', 'videos', 'audio', 'files'];

interface CategoryGroup {
  id: string;
  name: string;
  channels: RawChannel[];
}

/** Vrai si le salon est une conversation privée (DM ou DM de groupe). */
function isDmChannel(c: RawChannel): boolean {
  return c.type === ChannelType.DM || c.type === ChannelType.GROUP_DM;
}

/**
 * Regroupe les salons par catégorie, dans l'ordre Discord. Pour la zone des
 * messages privés (`dmZone`), pas de catégories : un seul groupe nommé
 * « Conversations » — un DM n'est pas un « salon ».
 */
function groupChannels(all: RawChannel[], dmZone: boolean): CategoryGroup[] {
  const cats = all
    .filter((c) => c.type === ChannelType.GUILD_CATEGORY)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const text = all
    .filter((c) => EXPORTABLE.has(c.type))
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const groups: CategoryGroup[] = [];
  const orphans = text.filter((c) => !c.parent_id);
  if (orphans.length) {
    groups.push({
      id: '_',
      name: dmZone ? t('overlay.conversations') : t('overlay.uncategorized'),
      channels: orphans,
    });
  }
  for (const cat of cats) {
    const channels = text.filter((c) => c.parent_id === cat.id);
    if (channels.length) {
      groups.push({ id: cat.id, name: cat.name ?? '·', channels });
    }
  }
  return groups;
}

/** Re-render quand le contrôleur notifie. */
function useControllerTick(controller: RemoteController): void {
  const [, force] = useReducer((n: number) => n + 1, 0);
  useEffect(() => controller.subscribe(force as () => void), [controller]);
}

/**
 * Télécharge un zip en appliquant le template de nom de fichier configuré
 * par l'utilisateur (Phase 3). Lecture du template au moment du clic plutôt
 * qu'en amont — l'utilisateur peut l'avoir modifié entre la fin de l'export
 * et le téléchargement. Si la lecture échoue ou que rien n'est défini, on
 * laisse le contrôleur appliquer son défaut historique.
 */
async function downloadWithTemplate(
  controller: RemoteController,
  item: QueueItemView,
): Promise<void> {
  try {
    const stored = await loadZipTemplate(chrome.storage.local);
    const template = stored ?? DEFAULT_ZIP_TEMPLATE;
    const filename = renderZipFilename(template, {
      guildName: item.guildName,
      now: new Date(),
    });
    void controller.downloadZip(item.runId, filename);
  } catch {
    // Storage indisponible — on délègue au comportement par défaut.
    void controller.downloadZip(item.runId);
  }
}

export function Overlay({
  controller,
  onClose,
}: {
  controller: RemoteController;
  onClose: () => void;
}): JSX.Element {
  useControllerTick(controller);

  const [activeGuild, setActiveGuild] = useState<RawGuild | null>(null);
  const [channels, setChannels] = useState<RawChannel[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [media, setMedia] = useState<MediaSelection>({ ...ALL_MEDIA });
  const [formats, setFormats] = useState<ExportFormat[]>([...DEFAULT_FORMATS]);
  const [focus, setFocus] = useState<RawChannel | null>(null);
  /** Sélection manuelle de messages, par salon (salonId → ids de messages). */
  const [manualSel, setManualSel] = useState<Map<string, Set<string>>>(new Map());
  /**
   * Fenêtre de suppression des messages cochés. Pointe sur le salon dont la sélection
   * manuelle est en cours de validation. `null` = modale fermée.
   */
  const [purgeTarget, setPurgeTarget] = useState<RawChannel | null>(null);
  const [afterDate, setAfterDate] = useState('');
  const [beforeDate, setBeforeDate] = useState('');
  const [search, setSearch] = useState('');
  const [minimized, setMinimized] = useState(false);
  const [includeThreads, setIncludeThreads] = useState(true);
  // Filtres de contenu.
  const [fContent, setFContent] = useState('');
  const [fAuthor, setFAuthor] = useState('');
  const [fMention, setFMention] = useState('');
  /**
   * Suggestions pour le champ « Auteur » du filtre. Alimentées depuis les
   * auteurs déjà vus dans les exports passés du serveur courant (best-effort,
   * branchement IDB à venir). Vide si aucun export précédent : l'input reste
   * pleinement fonctionnel. Branché à `<datalist id="vespry-authors">`.
   */
  const [knownAuthors] = useState<string[]>([]);
  /** Zones-drapeaux actives (pinned, image, sticker…) — un critère sans saisie. */
  const [flags, setFlags] = useState<Set<FlagKind>>(new Set());
  /** Combinaison des zones de critères : OU (`any`) ou ET (`all`). */
  const [zoneMode, setZoneMode] = useState<ZoneMode>('any');
  /** Signatures de zones inversées (NON logique). */
  const [negated, setNegated] = useState<Set<string>>(new Set());
  const [reactionUsers, setReactionUsers] = useState(false);
  /** Export incrémental — seulement les messages depuis le dernier export. */
  const [incremental, setIncremental] = useState(false);
  /**
   * Date du dernier export réussi par serveur. Alimentée au montage via
   * `controller.listRuns()`. Affichée sous le toggle Incrémental pour lever
   * l'ambiguïté « est-ce qu'il y a déjà eu un export ? ». Cf. feedback Sam
   * 2026-05-21. Map<guildId, lastUpdatedAt>.
   */
  const [lastRunByGuild, setLastRunByGuild] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    void controller.listRuns().then((runs) => {
      const map = new Map<string, number>();
      for (const r of runs) {
        const prev = map.get(r.guildId) ?? 0;
        if (r.updatedAt > prev) map.set(r.guildId, r.updatedAt);
      }
      setLastRunByGuild(map);
    });
  }, [controller]);
  /** Opt-in à l'envoi de rapports de schéma anonymes (aide la détection). */
  const [schemaOptIn, setSchemaOptIn] = useState(false);
  useEffect(() => {
    void isSchemaReportEnabled().then(setSchemaOptIn);
  }, []);
  /** « Refaire automatiquement » : cet export devient la sauvegarde. */
  const [repeat, setRepeat] = useState<'no' | ScheduleFrequency>('no');
  const [repeatHour, setRepeatHour] = useState(defaultHourUtc);
  const schedule = useSchedule();
  const listRuns = useCallback(() => controller.listRuns(), [controller]);
  /** Découpage des gros salons : messages/fichier (0 = pas de découpage). */
  const [partitionSize, setPartitionSize] = useState(0);
  /**
   * Mot de passe AES-256 du zip (Phase 4 — opt-in). RAM uniquement, jamais
   * persisté. Propagé à `enqueue()` au clic « Ajouter à la file », vidé
   * juste après comme `manualSel` / `selected`.
   */
  const [zipPassword, setZipPassword] = useState('');
  const [view, setView] = useState<'export' | 'cleanup' | 'backup' | 'credits'>('export');
  const [theme, setTheme] = useState<ThemePref>('dark');
  const [credits, setCredits] = useState<Credits | null>(null);
  const [donorFeed, setDonorFeed] = useState<DonorFeed | null>(null);
  const [showSupport, setShowSupport] = useState(false);
  const [celebrate, setCelebrate] = useState(false);

  /**
   * Acquittement de l'avertissement ToS Discord (cf. modale au premier
   * export). Persisté dans `chrome.storage.local` clé `vespry.tosAcked` —
   * une fois coché « ne plus afficher », on ne re-pose plus la question.
   * Tant que `null` (chargement), on suppose acked=false par sécurité.
   */
  const [tosAcked, setTosAcked] = useState<boolean>(false);
  const [showToS, setShowToS] = useState(false);
  /**
   * Modale « gros export » — affichée avant le lancement si l'utilisateur
   * a coché ≥ 8 salons. `null` = fermée, sinon contient le nombre de
   * salons pour l'affichage. `largeRunAcked` (RAM uniquement, pas
   * persisté entre sessions) évite de re-prompter dans la même session
   * une fois l'utilisateur informé. Cf. feedback Sam 2026-05-19.
   */
  const [showLargeRun, setShowLargeRun] = useState<number | null>(null);
  const [largeRunAcked, setLargeRunAcked] = useState(false);
  // Le tutoriel ne vit plus dans l'overlay : il est piloté par le
  // content-script et monté dans son propre host DOM (cf.
  // `src/content/overlay/mount-tutorial.tsx`). Ça permet au backdrop de
  // couvrir tout l'écran (le shadow Vespry est dans un parent avec
  // `filter: blur` qui casse `position: fixed`) et de cibler aussi bien
  // le bouton lanceur Discord que les éléments du panneau Vespry.
  /**
   * Spinner sur le bouton « Lancer » pendant l'estimation pré-flight
   * (~1-3 s). Cf. enqueue() qui appelle controller.estimate avant
   * de décider d'afficher la modale gros export ou de lancer direct.
   */
  const [estimating, setEstimating] = useState(false);

  useEffect(() => {
    void getThemePref().then(setTheme);
    void loadCredits().then(setCredits);
    void chrome.storage.local.get('vespry.tosAcked').then((r) => {
      setTosAcked(Boolean(r['vespry.tosAcked']));
    });
  }, []);

  // Le mur des soutiens se charge dès que le moteur (offscreen) répond — c'est
  // lui qui fait le fetch, la CSP de Discord bloquant l'overlay.
  useEffect(() => {
    if (!controller.ready) return;
    void controller.getDonors().then((f) => {
      if (f) setDonorFeed(f);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller.ready]);

  // La page de retour Stripe (popup) prévient l'overlay par postMessage : on
  // ferme la modale, on fête le don (confettis + toast), et on rafraîchit le
  // mur. Double rafraîchissement : le webhook Stripe peut arriver après le
  // postMessage — le second passage rattrape le nouveau soutien.
  useEffect(() => {
    function onMsg(e: MessageEvent): void {
      if (e.data !== 'vespry-donation-ok') return;
      setShowSupport(false);
      setCelebrate(true);
      const refresh = (): void => {
        void controller.getDonors().then((f) => {
          if (f) setDonorFeed(f);
        });
      };
      refresh();
      window.setTimeout(refresh, 4200);
      window.setTimeout(() => setCelebrate(false), 3400);
    }
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [controller]);

  function cycleTheme(): void {
    const next = nextThemePref(theme);
    setTheme(next);
    setThemePref(next);
  }

  const resolvedTheme = resolveTheme(theme);

  // Sélectionne le premier serveur dès qu'ils sont chargés.
  useEffect(() => {
    if (!activeGuild && controller.guilds[0]) selectGuild(controller.guilds[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller.guilds.length]);

  /** Bascule la sélection manuelle d'un message dans un salon. */
  function toggleMessage(channelId: string, msgId: string): void {
    const next = new Map(manualSel);
    const set = new Set(next.get(channelId) ?? []);
    if (set.has(msgId)) set.delete(msgId);
    else set.add(msgId);
    if (set.size > 0) next.set(channelId, set);
    else next.delete(channelId);
    setManualSel(next);
  }

  /**
   * Sélectionne ou désélectionne un INTERVALLE de messages — utilisé par
   * le Shift+clic dans l'aperçu central. Cohérent avec le pattern macOS
   * Finder / Gmail : si l'ancre est cochée, on COCHE l'intervalle ; si
   * l'ancre est décochée, on DÉCOCHE l'intervalle. Un seul setState pour
   * tout le lot — pas N appels au toggle.
   */
  function setMessageRange(
    channelId: string,
    rangeIds: string[],
    select: boolean,
  ): void {
    const next = new Map(manualSel);
    const set = new Set(next.get(channelId) ?? []);
    for (const id of rangeIds) {
      if (select) set.add(id);
      else set.delete(id);
    }
    if (set.size > 0) next.set(channelId, set);
    else next.delete(channelId);
    setManualSel(next);
  }

  /** Zones de sélection actives — dérivées des filtres + sélection manuelle. */
  const zones = useMemo<SelectionZone[]>(() => {
    const z: SelectionZone[] = [];
    if (afterDate || beforeDate) {
      z.push({
        kind: 'period',
        ...(afterDate ? { afterMs: Date.parse(afterDate) } : {}),
        ...(beforeDate ? { beforeMs: Date.parse(beforeDate) + 86_399_999 } : {}),
      });
    }
    if (fAuthor.trim()) z.push({ kind: 'author', query: fAuthor.trim() });
    if (fContent.trim()) z.push({ kind: 'content', query: fContent.trim() });
    if (fMention.trim()) z.push({ kind: 'mention', query: fMention.trim() });
    for (const f of FLAG_KINDS) if (flags.has(f)) z.push({ kind: f } as SelectionZone);
    for (const [chId, ids] of manualSel) {
      if (ids.size > 0) z.push({ kind: 'manual', channelId: chId, ids: [...ids] });
    }
    // Applique le NON logique aux zones marquées inversées.
    return z.map((zone) =>
      negated.has(zoneSig(zone)) ? { ...zone, negate: true } : zone);
  }, [afterDate, beforeDate, fAuthor, fContent, fMention, flags, manualSel, negated]);

  // Dernière demande gagne : la liste d'un serveur quitté ne remplace jamais
  // celle du serveur affiché (cf. launch-guards, essai réel du 06/11/2026).
  const channelLoads = useRef(createLatestGate()).current;

  /** `preselect` : salons à cocher dès que la liste est là (`all` = tous). */
  function selectGuild(guild: RawGuild, preselect: string[] | 'all' = []): void {
    setActiveGuild(guild);
    setChannels([]);
    setSelected(new Set());
    setManualSel(new Map());
    setFocus(null);
    setLoadingChannels(true);
    const token = channelLoads.begin();
    void controller.loadChannels(guild.id).then((ch) => {
      if (!channelLoads.isCurrent(token)) return;
      setChannels(ch);
      setLoadingChannels(false);
      if (preselect.length === 0) return;
      const visible = groupChannels(ch, guild.id === DM_ZONE).flatMap((g) => g.channels.map((c) => c.id));
      setSelected(new Set(preselect === 'all' ? visible : visible.filter((id) => preselect.includes(id))));
    });
  }

  /** « Changer » : l'écran d'export, réglé comme la sauvegarde en cours. */
  function editBackup(s: ScheduledExport): void {
    const guild = s.guildId === DM_ZONE
      ? { id: DM_ZONE, name: t('overlay.dms') }
      : controller.guilds.find((g) => g.id === s.guildId);
    setView('export');
    if (!guild) return;
    selectGuild(guild, s.channels?.map((c) => c.id) ?? 'all');
    setRepeat(s.frequency);
    setRepeatHour(s.hourUtc);
    const o = s.options;
    if (!o) return;
    setMedia(o.media);
    setFormats(o.formats);
    setIncludeThreads(o.includeThreads);
    setReactionUsers(o.includeReactionUsers ?? false);
    setPartitionSize(o.partitionSize ?? 0);
    setZoneMode(o.zoneMode);
    setAfterDate('');
    setBeforeDate('');
    const query = (kind: 'author' | 'content' | 'mention'): string =>
      o.zones.flatMap((z) => (z.kind === kind ? [z.query] : []))[0] ?? '';
    setFAuthor(query('author'));
    setFContent(query('content'));
    setFMention(query('mention'));
    setFlags(new Set(FLAG_KINDS.filter((f) => o.zones.some((z) => z.kind === f))));
    setNegated(new Set(o.zones.filter((z) => z.negate).map(zoneSig)));
  }

  /** Enregistre l'export qui part comme sauvegarde : mêmes salons, mêmes réglages. */
  async function scheduleBackup(guild: RawGuild, frequency: ScheduleFrequency, extras: EnqueueExtras): Promise<void> {
    const now = Date.now();
    const kept = channels.filter((c) => selected.has(c.id));
    // Tout coché = tout le serveur, salons créés plus tard compris. Les messages privés restent une liste choisie.
    const all = guild.id !== DM_ZONE && selected.size >= totalChannels;
    await saveSchedule(chrome.storage.local, {
      guildId: guild.id,
      guildName: guild.name,
      frequency,
      hourUtc: repeatHour,
      startedAt: now,
      lastFiredAt: now,
      ...(!all && { channels: kept.map((c) => ({ id: c.id, name: c.name ?? c.recipients?.map((r) => r.global_name ?? r.username).join(', ') ?? c.id })) }),
      options: {
        media,
        formats: extras.formats,
        includeThreads,
        ...(reactionUsers && { includeReactionUsers: true }),
        partitionSize,
        // Une période ou des messages cochés à la main n'ont de sens que pour cet export-ci.
        zones: zones.filter((z) => z.kind !== 'period' && z.kind !== 'manual'),
        zoneMode,
      },
    });
  }

  const groups = useMemo(
    () => groupChannels(channels, activeGuild?.id === DM_ZONE),
    [channels, activeGuild],
  );
  const totalChannels = useMemo(
    () => groups.reduce((s, g) => s + g.channels.length, 0),
    [groups],
  );
  const visibleGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        channels: g.channels.filter((c) => (c.name ?? '').toLowerCase().includes(q)),
      }))
      .filter((g) => g.channels.length > 0);
  }, [groups, search]);

  function toggleChannel(id: string): void {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  function toggleGroup(group: CategoryGroup): void {
    const next = new Set(selected);
    const allOn = group.channels.every((c) => next.has(c.id));
    for (const c of group.channels) {
      if (allOn) next.delete(c.id);
      else next.add(c.id);
    }
    setSelected(next);
  }

  function selectAll(on: boolean): void {
    if (!on) return setSelected(new Set());
    const next = new Set<string>();
    for (const g of groups) for (const c of g.channels) next.add(c.id);
    setSelected(next);
  }

  /** Une sauvegarde se répète sur des salons, pas sur des messages cochés un par un. */
  const repeating = repeat !== 'no' && selected.size > 0;

  function doEnqueue(): void {
    // Salons exportés : cochés OU porteurs d'une sélection manuelle.
    const picked = channels.filter(
      (c) => selected.has(c.id) || (manualSel.get(c.id)?.size ?? 0) > 0,
    );
    if (!activeGuild || picked.length === 0) return;
    const extras: EnqueueExtras = {
      includeThreads,
      zones,
      zoneMode,
      partitionSize,
      // Garde-fou : au moins un format, sinon le paquet serait vide.
      formats: formats.length > 0 ? formats : [...DEFAULT_FORMATS],
    };
    if (reactionUsers) extras.includeReactionUsers = true;
    if (incremental) extras.incremental = true;
    if (zipPassword) extras.zipPassword = zipPassword;
    if (repeating) {
      const guild = activeGuild;
      const frequency = repeat;
      const update = schedule?.guildId === guild.id;
      void backupZipName(chrome.storage.local, guild.name).then(async (saveAs) => {
        await controller.enqueue(guild, picked, media, { ...extras, backup: { saveAs, update } });
        await scheduleBackup(guild, frequency, extras);
      });
    } else void controller.enqueue(activeGuild, picked, media, extras);
    setRepeat('no');
    setSelected(new Set());
    setManualSel(new Map());
    setFocus(null);
    // Sécurité : le mot de passe n'est pas censé survivre à la commande
    // (UN run = UN ciblage). On le vide ; si l'utilisateur enchaîne un
    // second export il devra le retaper.
    setZipPassword('');
  }

  /**
   * Wrapper de `doEnqueue` qui gate :
   *   1. sur l'acquittement ToS Discord (au premier export, sauf opt-out),
   *   2. sur un avertissement « gros export » au-delà d'un seuil de
   *      MESSAGES estimés (et non plus de salons — Sam 2026-05-19 :
   *      8 salons × 3 msgs n'est pas dangereux, 1 salon × 200 000 si).
   *
   * L'estimation est faite en pré-flight (~1-3 s) AVANT le run réel,
   * via `controller.estimate()` qui fait une search Discord sur chaque
   * salon. Spinner sur le bouton pendant l'attente.
   */
  async function enqueue(tosConfirmed = false): Promise<void> {
    const picked = channels.filter(
      (c) => selected.has(c.id) || (manualSel.get(c.id)?.size ?? 0) > 0,
    );
    const step = nextLaunchStep({
      tosAcked,
      tosConfirmed,
      largeRunAcked,
      pickedCount: activeGuild ? picked.length : 0,
    });
    if (step === 'tos') {
      setShowToS(true);
      return;
    }
    if (step === 'nothing' || !activeGuild) return;
    // Gros export déjà acquitté pour cette session, ou très peu de salons :
    // on n'estime même pas.
    if (step === 'enqueue') {
      doEnqueue();
      return;
    }
    // Pré-flight : une recherche par salon, en série au rythme choisi et
    // mise en cache 30 min côté moteur. Spinner sur le bouton pendant l'attente.
    setEstimating(true);
    try {
      const { total, stop } = await controller.estimate(
        activeGuild.id,
        picked.map((c) => c.id),
      );
      // Discord a refusé pendant l'estimation (ou le moteur était déjà
      // arrêté) : on ne lance RIEN. Le bandeau d'arrêt, au-dessus du bouton,
      // dit pourquoi (relecture Codex H4 : l'export partait quand même).
      if (stop) return;
      // Seuil : 10 000 messages — ordre de grandeur où la durée se voit
      // (100 lots au rythme Discret, plus les pauses régulières). `null` (toutes les searches ont échoué) →
      // on continue sans avertir, l'utilisateur le verra au pré-comptage
      // du runner.
      if (total !== null && total >= 10_000) {
        setShowLargeRun(total);
        return;
      }
    } finally {
      setEstimating(false);
    }
    doEnqueue();
  }

  /** Bascule un drapeau de critère (pinned, image, sticker…). */
  function toggleFlag(f: FlagKind): void {
    const next = new Set(flags);
    if (next.has(f)) next.delete(f);
    else next.add(f);
    setFlags(next);
  }

  /** Inverse une zone (NON logique) — basé sur sa signature. */
  function toggleNegate(z: SelectionZone): void {
    const sig = zoneSig(z);
    const next = new Set(negated);
    if (next.has(sig)) next.delete(sig);
    else next.add(sig);
    setNegated(next);
  }

  /** Retire une zone : remet à zéro l'entrée correspondante. */
  function clearZone(z: SelectionZone): void {
    if (z.kind === 'period') { setAfterDate(''); setBeforeDate(''); }
    else if (z.kind === 'author') setFAuthor('');
    else if (z.kind === 'content') setFContent('');
    else if (z.kind === 'mention') setFMention('');
    else if (z.kind === 'manual') {
      const next = new Map(manualSel);
      next.delete(z.channelId);
      setManualSel(next);
    } else {
      // zone-drapeau
      const next = new Set(flags);
      next.delete(z.kind as FlagKind);
      setFlags(next);
    }
  }

  /** Critères du groupe « Filtres » réellement posés, pour l'annoncer sans l'ouvrir. */
  const filterCount = [fAuthor, fContent, fMention].filter((v) => v.trim()).length + flags.size;
  /** Même règle que `doEnqueue` : salons cochés OU porteurs d'une sélection manuelle. */
  const pickedCount = channels.filter(
    (c) => selected.has(c.id) || (manualSel.get(c.id)?.size ?? 0) > 0,
  ).length;

  if (minimized) {
    return (
      <div class="v-root" data-theme={resolvedTheme}>
        <MiniWidget controller={controller} onExpand={() => setMinimized(false)} />
      </div>
    );
  }
  if (controller.error) {
    const noToken = controller.error === 'no-token';
    return (
      <Shell onClose={onClose} theme={resolvedTheme} compact>
        <div class="v-empty" style="flex:1">
          <OwlMark class="v-mark" />
          <strong>{noToken ? t('overlay.no_token_title') : t('overlay.engine_error')}</strong>
          <span>{noToken ? t('overlay.no_token_body') : controller.error}</span>
          {controller.halt && (
            // Refus de Discord au chargement de la session : verrou posé, rien
            // ne repart seul (Codex H3). Seul ce bouton relance.
            <div class="v-stop-reason v-halt" role="alert">
              <span>{t(`stop.${controller.halt}`)}</span>
              <button class="v-btn v-btn--ghost" onClick={() => { void controller.clearHalt(); }}>
                {t('queue.resume')}
              </button>
            </div>
          )}
          <div style="display:flex;gap:10px;margin-top:8px">
            {noToken && (
              <button
                class="v-btn"
                onClick={() => { window.location.href = 'https://discord.com/login'; }}
              >
                {t('overlay.go_login')}
              </button>
            )}
            <button class="v-btn v-btn--ghost" onClick={() => window.location.reload()}>
              {t('overlay.reload')}
            </button>
          </div>
          {!noToken && (
            <ReportLink
              summary={`Overlay error: ${controller.error}`}
              log={[]}
              label={t('report.problem')}
            />
          )}
        </div>
      </Shell>
    );
  }
  if (!controller.ready) {
    return (
      <Shell onClose={onClose} theme={resolvedTheme} compact>
        <div class="v-empty" style="flex:1">
          <OwlMark class="v-mark" />
          <span>{t('overlay.loading')}</span>
        </div>
      </Shell>
    );
  }

  return (
    <>
    <Shell onClose={onClose} theme={resolvedTheme}>
      {/* header de confirmation */}
      <div class="v-top">
        <span class="v-logo"><OwlMark class="v-mark" />Vespry</span>
        <nav class="v-tabs">
          {(['export', 'cleanup', 'backup'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-current={view === v ? 'page' : undefined}
              onClick={() => setView(v)}
            >
              {t(`tab.${v}`)}
            </button>
          ))}
        </nav>
        <span class="v-sum" />
        <span class="v-theme-btn" onClick={cycleTheme} title={t(`theme.${theme}`)}>
          <ThemeIcon pref={theme} /> {t(`theme.${theme}`)}
        </span>
        <span class="v-close" onClick={() => setMinimized(true)} title={t('overlay.minimize')}>
          <IconMinimize />
        </span>
        <span class="v-close" onClick={onClose} title={t('overlay.close')}>
          <IconClose />
        </span>
      </div>

      {view === 'backup' ? (
        <>
          <BackupView onPick={() => setView('export')} onEdit={editBackup} listRuns={listRuns} />
          {/* La sauvegarde qui tourne se suit ici aussi. */}
          <ExportQueue controller={controller} />
        </>
      ) : view === 'credits' ? (
        <CreditsPanel
          onBack={() => setView('export')}
          credits={credits}
          feed={donorFeed}
          onSupport={() => setShowSupport(true)}
        />
      ) : (
      <>
      <div class="v-mid">
        {/* rail serveurs */}
        <div class="v-rail">
          <div
            class={`v-sic ${activeGuild?.id === DM_ZONE ? 'act' : ''}`}
            title={t('overlay.dms')}
            onClick={() => selectGuild({ id: DM_ZONE, name: t('overlay.dms') })}
          >
            <IconMail />
          </div>
          {controller.guilds.map((g) => {
            const icon = guildIconUrl(g);
            return (
              <div
                key={g.id}
                class={`v-sic ${activeGuild?.id === g.id ? 'act' : ''}`}
                title={g.name}
                onClick={() => selectGuild(g)}
              >
                {icon
                  ? <img src={icon} alt="" loading="lazy" />
                  : g.name.slice(0, 2).toUpperCase()}
              </div>
            );
          })}
        </div>

        {/* liste des salons — l'en-tête est la case maître « tout le serveur » */}
        <div class="v-clist">
          <div
            class="v-clist-hd v-clist-master"
            onClick={() => selectAll(selected.size < totalChannels)}
            title={t('overlay.select_all')}
          >
            <span
              class={`v-cbx ${
                totalChannels > 0 && selected.size === totalChannels
                  ? 'on'
                  : selected.size > 0 ? 'part' : ''
              }`}
            >
              {totalChannels > 0 && selected.size === totalChannels
                ? <IconCheck />
                : selected.size > 0 ? <IconMinus /> : null}
            </span>
            <span class="v-clist-name">{activeGuild?.name ?? '·'}</span>
            {totalChannels > 0 && (
              <span class="v-clist-count">{selected.size}/{totalChannels}</span>
            )}
          </div>
          <input
            class="v-search"
            type="text"
            placeholder={t('overlay.search_channels')}
            value={search}
            onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          />
          <div class="v-clist-scroll">
            {loadingChannels && <div class="v-cat">{t('overlay.loading')}</div>}
            {visibleGroups.map((group) => {
              const on = group.channels.filter((c) => selected.has(c.id)).length;
              return (
                <div key={group.id}>
                  <div class="v-cat" onClick={() => toggleGroup(group)}>
                    <span
                      class={`v-cbx ${
                        on === group.channels.length ? 'on' : on > 0 ? 'part' : ''
                      }`}
                    >
                      {on === group.channels.length
                        ? <IconCheck />
                        : on > 0 ? <IconMinus /> : null}
                    </span>
                    {group.name}
                  </div>
                  {group.channels.map((c) => (
                    <div
                      key={c.id}
                      class={`v-crow ${focus?.id === c.id ? 'sel' : ''}`}
                      onClick={() => setFocus(c)}
                    >
                      <span
                        class={`v-cbx ${selected.has(c.id) ? 'on' : ''}`}
                        onClick={(e: MouseEvent) => {
                          e.stopPropagation();
                          toggleChannel(c.id);
                        }}
                      >
                        {selected.has(c.id) ? <IconCheck /> : null}
                      </span>
                      {!isDmChannel(c) && <span class="v-hash">#</span>}
                      {c.name}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>

        {view === 'cleanup' ? (
          <CleanupPanes
            controller={controller}
            guild={activeGuild}
            isDm={activeGuild?.id === DM_ZONE}
            channels={groups.flatMap((g) => g.channels)}
            selected={selected}
            totalChannels={totalChannels}
          />
        ) : (
        <>
        {/* aperçu des messages — façon Discord */}
        <div class="v-chat">
          <div class="v-chat-hd">
            {focus && !isDmChannel(focus) && (
              <span class="v-hash" style="font-size:20px">#</span>
            )}
            <span class="v-name">{focus?.name ?? t('overlay.preview')}</span>
          </div>
          <MessagePreview
            controller={controller}
            channel={focus}
            zones={zones}
            zoneMode={zoneMode}
            manualIds={(focus && manualSel.get(focus.id)) || undefined}
            onToggleMessage={(id) => focus && toggleMessage(focus.id, id)}
            onSelectRange={(ids, select) =>
              focus && setMessageRange(focus.id, ids, select)}
          />
        </div>

        {/* panneau d'export — à droite : l'essentiel visible, le reste replié en
            groupes qui disent leur état (cf. SettingsGroup). */}
        <div class="v-side">
          <div class="v-side-hd">
            <span>{t('overlay.settings')}</span>
          </div>
          <div class="v-side-body">
            {zones.length > 0 && (
              <div class="v-field v-field--zones">
                <label>{t('zones.active')}</label>
                <>
                  {zones.filter((z) => z.kind !== 'manual').length >= 2 && (
                    <div class="v-zonemode">
                      <span
                        class={zoneMode === 'any' ? 'on' : ''}
                        onClick={() => setZoneMode('any')}
                      >
                        {t('zones.mode_any')}
                      </span>
                      <span
                        class={zoneMode === 'all' ? 'on' : ''}
                        onClick={() => setZoneMode('all')}
                      >
                        {t('zones.mode_all')}
                      </span>
                    </div>
                  )}
                  <div class="v-zones">
                    {zones.map((z, i) => (
                      <span class={`v-zone ${z.negate ? 'v-zone--neg' : ''}`} key={i}>
                        <span class="v-zone-lbl">{zoneLabel(z, channels)}</span>
                        {z.kind !== 'manual' && (
                          <span
                            class={`v-zone-neg ${z.negate ? 'on' : ''}`}
                            title={t('zones.negate')}
                            onClick={() => toggleNegate(z)}
                          >
                            ≠
                          </span>
                        )}
                        <span
                          class="v-zone-x"
                          title={t('zones.remove')}
                          onClick={() => clearZone(z)}
                        >
                          <IconClose />
                        </span>
                      </span>
                    ))}
                  </div>
                </>
              </div>
            )}
            <div class="v-field">
              <label>
                {t('overlay.period_label')}
                <HelpTip text={t('tip.period')} />
              </label>
              <div class="v-daterow">
                <input
                  class="v-date"
                  type="date"
                  value={afterDate}
                  onInput={(e) => setAfterDate((e.target as HTMLInputElement).value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                />
                <span class="v-muted">→</span>
                <input
                  class="v-date"
                  type="date"
                  value={beforeDate}
                  onInput={(e) => setBeforeDate((e.target as HTMLInputElement).value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                />
              </div>
              <CheckRow
                on={incremental}
                onToggle={() => setIncremental(!incremental)}
                label={t('filter.incremental')}
                help={t('tip.incremental')}
              />
              {/* Indique la fraîcheur du dernier export du serveur courant.
                  Si aucun export précédent, on le dit aussi : l'utilisateur
                  sait que cocher Incrémental fera un export complet la
                  première fois. Cf. feedback Sam 2026-05-21. */}
              {activeGuild && (
                <div class="v-help" style="margin-top:0;padding-left:26px">
                  {lastRunByGuild.has(activeGuild.id)
                    ? t('incremental.last_export', {
                        when: formatRelativePast(
                          lastRunByGuild.get(activeGuild.id) as number,
                          Date.now(),
                        ),
                      })
                    : t('incremental.never_exported')}
                </div>
              )}
            </div>
            <div class="v-field">
              <label>{t('overlay.media_label')}</label>
              <div class="v-mchips">
                {[...MEDIA_KEYS, ...(activeGuild && activeGuild.id !== DM_ZONE ? ['server' as const] : [])].map((key) => (
                  <span
                    key={key}
                    class={`v-mchip ${media[key] ? 'on' : ''}`}
                    onClick={() => setMedia({ ...media, [key]: !media[key] })}
                  >
                    {t(`media.${key}`)}
                  </span>
                ))}
              </div>
            </div>
            <div class="v-field">
              <label>
                {t('overlay.format_label')}
                <HelpTip text={t('tip.formats')} />
              </label>
              <div class="v-mchips">
                {ALL_FORMATS.map((f) => {
                  const on = formats.includes(f);
                  return (
                    <span
                      key={f}
                      class={`v-mchip ${on ? 'on' : ''}`}
                      onClick={() =>
                        setFormats(
                          on
                            ? formats.filter((x) => x !== f)
                            // « Médias seuls » exclut les fichiers de messages, et réciproquement.
                            : f === 'media' ? [f] : [...formats.filter((x) => x !== 'media'), f],
                        )}
                    >
                      {t(`format.${f}`)}
                    </span>
                  );
                })}
              </div>
            </div>
            {focus && activeGuild && (manualSel.get(focus.id)?.size ?? 0) > 0 && (
              <div class="v-field">
                <label>{t('purge.section')}</label>
                <button
                  class="v-btn v-btn-danger"
                  onClick={() => setPurgeTarget(focus)}
                >
                  {t('purge.button', {
                    n: String(manualSel.get(focus.id)?.size ?? 0),
                  })}
                </button>
                <div class="v-help">{t('purge.section_help')}</div>
              </div>
            )}
            <SettingsGroup
              name="filters"
              title={t('group.filters')}
              state={filterCount > 0 ? t('group.active', { n: filterCount }) : t('group.none')}
              active={filterCount > 0}
            >
              <div class="v-filter-inputs">
                <input
                  class="v-input"
                  type="text"
                  list="vespry-authors"
                  placeholder={t('filter.author')}
                  value={fAuthor}
                  onInput={(e) => setFAuthor((e.target as HTMLInputElement).value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                />
                <datalist id="vespry-authors">
                  {knownAuthors.map((a) => (
                    <option key={a} value={a} />
                  ))}
                </datalist>
                <input
                  class="v-input"
                  type="text"
                  placeholder={t('filter.content')}
                  value={fContent}
                  onInput={(e) => setFContent((e.target as HTMLInputElement).value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                />
                <input
                  class="v-input"
                  type="text"
                  placeholder={t('filter.mention')}
                  value={fMention}
                  onInput={(e) => setFMention((e.target as HTMLInputElement).value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                />
              </div>
              <div class="v-mchips">
                {FLAG_KINDS.map((f) => (
                  <span
                    key={f}
                    class={`v-mchip ${flags.has(f) ? 'on' : ''}`}
                    onClick={() => toggleFlag(f)}
                  >
                    {t(`zone.${f}`)}
                  </span>
                ))}
              </div>
              <CheckRow
                on={includeThreads}
                onToggle={() => setIncludeThreads(!includeThreads)}
                label={t('overlay.include_threads')}
              />
              <CheckRow
                on={reactionUsers}
                onToggle={() => setReactionUsers(!reactionUsers)}
                label={t('filter.reaction_users')}
              />
            </SettingsGroup>
            <SettingsGroup
              name="file"
              title={t('group.file')}
              state={zipPassword ? `.zip · ${t('group.encrypted')}` : '.zip'}
              active={zipPassword.length > 0 || partitionSize > 0}
            >
              <div class="v-field">
                <label>
                  {t('overlay.partition_label')}
                  <HelpTip text={t('tip.partition')} />
                </label>
                <div class="v-mchips">
                  {PARTITION_SIZES.map((size) => (
                    <span
                      key={size}
                      class={`v-mchip ${partitionSize === size ? 'on' : ''}`}
                      onClick={() => setPartitionSize(size)}
                    >
                      {size === 0
                        ? t('partition.none')
                        : t('partition.size', { n: size.toLocaleString() })}
                    </span>
                  ))}
                </div>
              </div>
              <FilenameTemplateField activeGuild={activeGuild} />
              <PasswordSection password={zipPassword} onChange={setZipPassword} />
            </SettingsGroup>
            <SettingsGroup
              name="pace"
              title={t('group.pace')}
              state={(t(`pace.${controller.pace}`).split(' · ')[0] ?? '')}
              active={controller.pace === 'normal'}
            >
              {/* Section Confidentialité — dédiée pour bien séparer un opt-in
                  de télémétrie (envoi anonyme côté réseau) d'un simple filtre
                  local. Cf. feedback Sam 2026-05-21 : le toggle était mal placé
                  dans « Filtres » et son intitulé n'était pas compréhensible. */}
              <PaceSetting controller={controller} />
              <div class="v-field">
                <label>{t('privacy.section')}</label>
                <CheckRow
                  on={schemaOptIn}
                  onToggle={() => {
                    const next = !schemaOptIn;
                    setSchemaOptIn(next);
                    void setSchemaReportEnabled(next);
                  }}
                  label={t('privacy.schema_optin')}
                  help={t('tip.schema_optin')}
                />
              </div>
            </SettingsGroup>
          </div>
          <div class="v-side-foot">
            {controller.halt && (
              /* Verrou d'arrêt du moteur : Discord a refusé, plus rien ne part
                 pour aucune tâche. Lancer est grisé tant que l'utilisateur n'a
                 pas décidé, en connaissance de cause, de réessayer. */
              <div class="v-stop-reason v-halt" role="alert">
                <span>{t(`stop.${controller.halt}`)}</span>
                <button class="v-btn v-btn--ghost" onClick={() => { void controller.clearHalt(); }}>
                  {t('queue.resume')}
                </button>
              </div>
            )}
            <p class="v-launch-sum">
              {pickedCount === 0
                ? t('launch.none')
                : t('launch.summary', {
                    n: pickedCount,
                    period: afterDate || beforeDate ? t('launch.dates') : t('launch.all_history'),
                    formats: (formats.length > 0 ? formats : DEFAULT_FORMATS).map((f) => t(`format.${f}`)).join(', '),
                  })}
            </p>
            {selected.size > 0 && (
              <div class="v-again">
                <span>{t('repeat.title')}</span>
                <Segmented
                  label={t('repeat.title')}
                  value={repeat}
                  options={[['no', t('repeat.no')], ['daily', t('repeat.daily')], ['weekly', t('repeat.weekly')]]}
                  onChange={setRepeat}
                />
                {repeating && (
                  <>
                    <label class="v-again-hour">
                      <span>{t('backup.time')}</span>
                      <HourSelect value={repeatHour} onChange={setRepeatHour} />
                    </label>
                    <p class="v-again-hint">
                      {t('repeat.hint')}
                      {zipPassword && ` ${t('repeat.no_password')}`}
                      {schedule && schedule.guildId !== activeGuild?.id && ` ${t('repeat.replaces', { name: schedule.guildName })}`}
                    </p>
                  </>
                )}
              </div>
            )}
            <button
              class="v-btn v-tuto-launch"
              disabled={
                estimating
                || controller.halt !== null
                || (selected.size === 0 && manualSel.size === 0)
              }
              onClick={() => { void enqueue(); }}
            >
              {estimating
                ? t('overlay.estimating')
                : repeating ? t('repeat.launch')
                : controller.queue.some((q) => q.status === 'in_progress')
                  ? t('overlay.add_to_queue')
                  : t('overlay.launch_export')}
            </button>
          </div>
        </div>
        </>
        )}
      </div>

      <ExportQueue controller={controller} />
      <DonorWall
        feed={donorFeed}
        credits={credits}
        onSupport={() => setShowSupport(true)}
      />
      </>
      )}
    </Shell>
    {showSupport && credits && (
      <SupportModal
        controller={controller}
        credits={credits}
        theme={resolvedTheme}
        onClose={() => setShowSupport(false)}
        onWall={() => {
          setShowSupport(false);
          setView('credits');
        }}
      />
    )}
    {showToS && (
      <div class="v-root" data-theme={resolvedTheme}>
        <ToSModal
          onCancel={() => setShowToS(false)}
          onConfirm={(remember) => {
            setShowToS(false);
            if (remember) {
              void chrome.storage.local.set({ 'vespry.tosAcked': true });
              setTosAcked(true);
            }
            // Repasse par la porte complète : l'avertissement « gros export »
            // ne doit pas être sauté au premier lancement.
            void enqueue(true);
          }}
        />
      </div>
    )}
    {showLargeRun !== null && (
      <div class="v-root" data-theme={resolvedTheme}>
        <LargeRunModal
          messageCount={showLargeRun}
          onCancel={() => setShowLargeRun(null)}
          onConfirm={() => {
            setShowLargeRun(null);
            setLargeRunAcked(true);
            doEnqueue();
          }}
        />
      </div>
    )}
    {celebrate && (
      <div class="v-root" data-theme={resolvedTheme}>
        <Confetti />
        <Toast text={t('wall.thank_toast')} />
      </div>
    )}
    {purgeTarget && activeGuild && (
      <div class="v-root" data-theme={resolvedTheme}>
        <PurgeModal
          controller={controller}
          guild={activeGuild}
          channel={purgeTarget}
          messageIds={[...(manualSel.get(purgeTarget.id) ?? new Set<string>())]}
          isDm={activeGuild.id === DM_ZONE}
          onClose={() => setPurgeTarget(null)}
          onConfirmed={() => {
            // Vide la sélection manuelle pour le salon ciblé — éviter de
            // re-cibler des messages qui vont être supprimés.
            const next = new Map(manualSel);
            next.delete(purgeTarget.id);
            setManualSel(next);
          }}
        />
      </div>
    )}
    </>
  );
}

function Shell({
  children,
  onClose,
  theme,
  compact = false,
}: {
  children: ComponentChildren;
  onClose: () => void;
  theme: 'dark' | 'light';
  /** Fenêtre réduite (carte « connecte-toi ») — grandit à la connexion. */
  compact?: boolean;
}): JSX.Element {
  const { size, handles } = useWindowSize();
  return (
    <div class="v-root" data-theme={theme}>
      <div class="v-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
        {/* fond bokeh — taches floues douces derrière la fenêtre */}
        <div class="v-bokeh" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => <i key={i} />)}
        </div>
        <div
          class={`v-frame ${compact ? 'v-frame--compact' : ''}`}
          style={compact ? undefined : { width: `${size.width}px`, height: `${size.height}px` }}
        >
          <div class="v-win">{children}</div>
          {!compact && handles}
        </div>
      </div>
    </div>
  );
}

/** URL d'avatar Discord d'un utilisateur (avatar par défaut si aucun). */
function avatarUrl(u: RawUser): string {
  if (u.avatar) {
    const ext = u.avatar.startsWith('a_') ? 'gif' : 'png';
    return `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.${ext}?size=64`;
  }
  let idx = 0;
  try {
    idx = Number((BigInt(u.id) >> 22n) % 6n);
  } catch {
    /* id non numérique — avatar 0 par défaut */
  }
  return `https://cdn.discordapp.com/embed/avatars/${idx}.png`;
}

/** Image d'un emoji personnalisé, comme dans Discord. */
function emojiUrl(id: string, animated: boolean): string {
  return `https://cdn.discordapp.com/emojis/${id}.${animated ? 'gif' : 'png'}`;
}

/** Horodatage court et lisible. */
function formatTime(ts: string): string {
  return formatMessageTime(ts);
}

/** Étiquettes de mentions Discord, traduites dans la langue de l'utilisateur. */
const MENTIONS: MentionLabels = {
  user: t('mention.user'),
  role: t('mention.role'),
  channel: t('mention.channel'),
};

/** Texte brut humanisé — pour les zones où on ne veut pas de HTML (embed desc courte). */
function cleanContent(text: string): string {
  return humanize(text, MENTIONS);
}

/** Construit la table des mentions résolues à partir de `message.mentions[]`. */
function resolvedFor(message: RawMessage): ResolvedMentions {
  const users: Record<string, string> = {};
  for (const u of message.mentions ?? []) {
    users[u.id] = u.global_name ?? u.username;
  }
  return { users };
}

/** Classe une pièce jointe par type, d'après son content-type ou extension. */
function attKind(a: RawAttachment): 'image' | 'audio' | 'video' | 'file' {
  const ct = a.content_type ?? '';
  if (ct.startsWith('image/') || /\.(png|jpe?g|gif|webp|avif|bmp)(\?|$)/i.test(a.url)) {
    return 'image';
  }
  if (ct.startsWith('audio/') || /\.(mp3|ogg|oga|wav|m4a|flac|opus)(\?|$)/i.test(a.url)) {
    return 'audio';
  }
  if (ct.startsWith('video/') || /\.(mp4|mov|webm|mkv|m4v)(\?|$)/i.test(a.url)) {
    return 'video';
  }
  return 'file';
}

/** Une pièce jointe : image, lecteur audio, lecteur vidéo, ou puce fichier. */
function Attachment({ att }: { att: RawAttachment }): JSX.Element {
  const url = att.proxy_url || att.url;
  switch (attKind(att)) {
    case 'image':
      return <img class="v-msg-img" src={url} alt={att.filename} loading="lazy" />;
    case 'audio':
      return (
        <div class="v-msg-audio">
          <span class="v-msg-fname">{att.filename}</span>
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <audio controls preload="none" src={url} />
        </div>
      );
    case 'video':
      // eslint-disable-next-line jsx-a11y/media-has-caption
      return <video class="v-msg-video" controls preload="metadata" src={url} />;
    default:
      return <span class="v-msg-file">{att.filename}</span>;
  }
}

/** Stickers affichables d'un message (PNG/APNG/GIF — Lottie ignoré). */
function stickerImages(m: RawMessage): { id: string; name: string; url: string }[] {
  return (m.sticker_items ?? [])
    .filter((s) => s.format_type !== 3)
    .map((s) => ({
      id: s.id,
      name: s.name,
      url: `https://media.discordapp.net/stickers/${s.id}.${s.format_type === 4 ? 'gif' : 'png'}`,
    }));
}

/** Embeds porteurs de contenu (on ignore les embeds vides / techniques). */
function cardEmbeds(m: RawMessage): RawEmbed[] {
  return m.embeds.filter(
    (e) => e.title || e.description || e.image?.url || e.thumbnail?.url,
  );
}

/** Carte d'embed simplifiée — barre de couleur, titre, description, image. */
function EmbedCard({ embed }: { embed: RawEmbed }): JSX.Element {
  const img = embed.image?.url ?? embed.thumbnail?.url;
  const accent = typeof embed.color === 'number'
    ? `#${embed.color.toString(16).padStart(6, '0')}`
    : 'var(--accent)';
  return (
    <div class="v-msg-embed" style={`border-left-color:${accent}`}>
      {embed.author?.name && <div class="v-embed-author">{embed.author.name}</div>}
      {embed.title && <div class="v-embed-title">{embed.title}</div>}
      {embed.description && (
        <div
          class="v-embed-desc"
          dangerouslySetInnerHTML={{
            __html: renderInlineHtml(embed.description, MENTIONS, undefined, emojiUrl),
          }}
        />
      )}
      {img && <img class="v-embed-img" src={img} alt="" loading="lazy" />}
    </div>
  );
}

/** Aplatit récursivement les composants — boutons et menus utiles. */
function flatComponents(components: RawComponent[]): RawComponent[] {
  const out: RawComponent[] = [];
  const walk = (list: RawComponent[]): void => {
    for (const c of list) {
      if (c.components) walk(c.components);
      if (c.accessory) walk([c.accessory]);
      if (c.type === 2 || (c.type >= 3 && c.type <= 8)) out.push(c);
    }
  };
  walk(components);
  return out;
}

/** Composants Discord (boutons, menus) — rendu visuel non interactif. */
function Components({ components }: { components: RawComponent[] }): JSX.Element | null {
  const flat = flatComponents(components);
  if (flat.length === 0) return null;
  return (
    <div class="v-components">
      {flat.map((c, i) => {
        if (c.type === 2) {
          const label = (c.emoji?.name ? `${c.emoji.name} ` : '') + (c.label ?? '·');
          if (c.style === 5 && c.url) {
            return (
              <a key={i} class="v-comp-btn link" href={c.url} target="_blank" rel="noopener noreferrer">
                {label}
              </a>
            );
          }
          return (
            <span key={i} class={`v-comp-btn ${c.disabled ? 'disabled' : ''}`}>
              {label}
            </span>
          );
        }
        return (
          <span key={i} class="v-comp-menu-label">▾ {c.placeholder ?? '·'}</span>
        );
      })}
    </div>
  );
}

/** Sondage Discord — titre, options, votes. */
function Poll({ poll }: { poll: RawPoll }): JSX.Element {
  const counts = new Map<number, number>();
  for (const c of poll.results?.answer_counts ?? []) counts.set(c.id, c.count);
  return (
    <div class="v-poll">
      <div class="v-poll-title">[{t('exp.poll')}]</div>
      <div class="v-poll-question">{poll.question.text ?? ''}</div>
      <ul class="v-poll-answers">
        {poll.answers.map((a) => {
          const c = counts.get(a.answer_id);
          return (
            <li key={a.answer_id}>
              {a.poll_media.emoji?.name && (
                <span class="v-poll-emoji">{a.poll_media.emoji.name} </span>
              )}
              {a.poll_media.text}
              {c !== undefined && (
                <span class="v-poll-votes"> · {t('exp.poll_votes', { n: c })}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Bandeau des réactions d'un message (emoji + compteur). */
function Reactions({ reactions }: { reactions: RawReaction[] }): JSX.Element {
  return (
    <div class="v-msg-reactions">
      {reactions.map((r, i) => (
        <span class="v-react" key={i}>
          {r.emoji.id
            ? (
              <img
                class="v-react-emoji"
                src={`https://cdn.discordapp.com/emojis/${r.emoji.id}.${r.emoji.animated ? 'gif' : 'png'}`}
                alt={r.emoji.name ?? ''}
                loading="lazy"
              />
            )
            : <span class="v-react-uni">{r.emoji.name}</span>}
          <span class="v-react-count">{r.count}</span>
        </span>
      ))}
    </div>
  );
}

/** Une ligne de message dans l'aperçu (groupée = même auteur enchaîné). */
function MessageRow({
  message,
  grouped,
  index,
  highlighted,
  checked,
  onToggle,
}: {
  message: RawMessage;
  grouped: boolean;
  index: number;
  /** Couvert par une zone de sélection → surligné. */
  highlighted: boolean;
  /** Coché manuellement. */
  checked: boolean;
  /**
   * Cliqué. `shiftKey` indique si l'utilisateur a tenu Shift — le parent
   * (MessagePreview) interprète : toggle simple ou sélection d'intervalle
   * depuis l'ancre. Cf. feedback Sam (2026-05-19).
   */
  onToggle: (shiftKey: boolean) => void;
}): JSX.Element {
  const m = message;
  const name = m.author.global_name ?? m.author.username;
  const stickers = stickerImages(m);
  const embeds = cardEmbeds(m);
  return (
    <div
      class={`v-msg ${grouped ? 'v-msg--grouped' : ''} ${highlighted ? 'v-msg--on' : ''}`}
      style={`animation-delay:${Math.min(index, 18) * 22}ms`}
      onClick={(e: MouseEvent) => {
        // Shift+clic au milieu d'un sélection HTML produit aussi un
        // `e.shiftKey` — on désélectionne d'abord le texte pour ne pas
        // surligner par accident à la place de cocher.
        if (e.shiftKey) window.getSelection()?.removeAllRanges();
        onToggle(e.shiftKey);
      }}
    >
      <span class={`v-cbx v-msg-cbx ${checked ? 'on' : ''}`}>
        {checked ? <IconCheck /> : null}
      </span>
      {grouped
        ? <div class="v-msg-gutter" />
        : <img class="v-msg-avatar" src={avatarUrl(m.author)} alt="" loading="lazy" />}
      <div class="v-msg-main">
        {m.referenced_message && (() => {
          const forwarded = m.message_reference?.type === 1;
          return (
            <div class={`v-msg-reply ${forwarded ? 'v-msg-reply--fwd' : ''}`}>
              <span class="v-msg-reply-arrow">{forwarded ? '↗' : '↪'}</span>
              <span class="v-msg-reply-author">
                {m.referenced_message.author.global_name
                  ?? m.referenced_message.author.username}
              </span>
              <span class="v-msg-reply-text">
                {stripMarks(cleanContent(m.referenced_message.content)).slice(0, 120)
                  || (m.referenced_message.attachments[0] ? `📎 ${m.referenced_message.attachments[0].filename}` : '')}
              </span>
            </div>
          );
        })()}
        {!grouped && (
          <div class="v-msg-head">
            <span class="v-msg-author">{name}</span>
            {m.pinned && <span class="v-msg-pin">{t('zone.pinned')}</span>}
            <span class="v-msg-time">{formatTime(m.timestamp)}</span>
            {m.edited_timestamp && (
              <span class="v-msg-edited">({t('exp.edited')})</span>
            )}
          </div>
        )}
        {m.content && (
          <div
            class="v-msg-content"
            dangerouslySetInnerHTML={{
              __html: renderInlineHtml(m.content, MENTIONS, resolvedFor(m), emojiUrl)
                // marqueur édité visible aussi quand le message est groupé
                + (grouped && m.edited_timestamp
                  ? ` <span class="v-msg-edited">(${t('exp.edited')})</span>`
                  : ''),
            }}
          />
        )}
        {snapshotsOf(m).map((s, i) => (
          <div class="v-msg-fwd" key={i}>
            <span class="v-msg-fwd-label">↗ {t('exp.forwarded')}</span>
            {s.content && (
              <div
                class="v-msg-content"
                dangerouslySetInnerHTML={{ __html: renderInlineHtml(s.content, MENTIONS, resolvedFor(s), emojiUrl) }}
              />
            )}
            {s.attachments.map((a) => <Attachment key={a.id} att={a} />)}
            {cardEmbeds(s).map((e, k) => <EmbedCard key={k} embed={e} />)}
          </div>
        ))}
        {m.thread?.name && (
          <span class="v-msg-thread">
            🧵 {m.thread.name}{m.thread.message_count ? ` · ${m.thread.message_count}` : ''}
          </span>
        )}
        {!m.content && grouped && m.edited_timestamp && (
          <span class="v-msg-edited">({t('exp.edited')})</span>
        )}
        {m.attachments.length > 0 && (
          <div class="v-msg-atts">
            {m.attachments.map((a) => <Attachment key={a.id} att={a} />)}
          </div>
        )}
        {stickers.length > 0 && (
          <div class="v-msg-atts">
            {stickers.map((s) => (
              <img key={s.id} class="v-msg-sticker" src={s.url} alt={s.name} loading="lazy" />
            ))}
          </div>
        )}
        {embeds.map((e, i) => <EmbedCard key={i} embed={e} />)}
        {m.poll && <Poll poll={m.poll} />}
        {m.components && <Components components={m.components} />}
        {m.reactions && m.reactions.length > 0 && <Reactions reactions={m.reactions} />}
      </div>
    </div>
  );
}

/**
 * Aperçu des messages d'un salon — affichage façon Discord, défilement
 * infini de l'historique, surlignage des messages couverts par une zone,
 * cases à cocher pour la sélection manuelle.
 */
function MessagePreview({
  controller,
  channel,
  zones,
  zoneMode,
  manualIds,
  onToggleMessage,
  onSelectRange,
}: {
  controller: RemoteController;
  channel: RawChannel | null;
  zones: SelectionZone[];
  zoneMode: ZoneMode;
  manualIds: Set<string> | undefined;
  onToggleMessage: (id: string) => void;
  /**
   * Sélection en intervalle (Shift+clic) — appelé avec la liste des ids
   * entre l'ancre et le message cliqué, et un drapeau `select` qui
   * indique si on coche (true) ou décoche (false) tout le lot. Géré en
   * un seul setState côté parent.
   */
  onSelectRange: (ids: string[], select: boolean) => void;
}): JSX.Element {
  const [messages, setMessages] = useState<RawMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [done, setDone] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const prependFrom = useRef<number | null>(null);
  const toBottom = useRef(false);
  /**
   * Ancre du Shift+clic : id du dernier message coché/décoché par un clic
   * SIMPLE. Le prochain clic avec Shift sélectionne l'intervalle entre
   * cette ancre et le message cliqué. Réinitialisée au changement de
   * salon (sinon l'ancre pointerait vers un message du salon précédent).
   * Cf. feedback Sam (2026-05-19 — Shift+clic ne fonctionnait pas).
   */
  const rangeAnchor = useRef<string | null>(null);
  /** Salon affiché : une page « plus ancienne » d'un salon quitté est ignorée. */
  const shownChannel = useRef<string | null>(null);

  // (re)charge l'aperçu au changement de salon.
  useEffect(() => {
    shownChannel.current = channel?.id ?? null;
    if (!channel) { setMessages([]); setDone(false); return undefined; }
    let cancelled = false;
    setMessages([]); setDone(false); setLoading(true); setLoadingMore(false);
    rangeAnchor.current = null;
    void controller.preview(channel.id).then((raw) => {
      if (cancelled) return;
      // API : récent → ancien ; affichage : ancien → récent.
      setMessages(raw.slice().reverse());
      setDone(raw.length < 100);
      setLoading(false);
      toBottom.current = true;
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel?.id]);

  // Après chargement initial → défile en bas ; après un prepend → conserve
  // la position visuelle (sinon la vue sauterait).
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (toBottom.current) {
      el.scrollTop = el.scrollHeight;
      toBottom.current = false;
    } else if (prependFrom.current !== null) {
      el.scrollTop += el.scrollHeight - prependFrom.current;
      prependFrom.current = null;
    }
  });

  function loadOlder(): void {
    const el = listRef.current;
    const oldest = messages[0];
    if (!channel || loadingMore || done || !oldest) return;
    setLoadingMore(true);
    const chId = channel.id;
    void controller.preview(chId, oldest.id).then((raw) => {
      // Salon changé pendant le chargement (fenêtre large au rythme Discret) :
      // ces messages ne vont pas en tête de l'aperçu d'un autre salon.
      if (shownChannel.current !== chId) return;
      if (el) prependFrom.current = el.scrollHeight;
      setMessages((cur) => [...raw.slice().reverse(), ...cur]);
      setDone(raw.length < 100);
      setLoadingMore(false);
    });
  }

  if (!channel) {
    return (
      <div class="v-empty" style="flex:1">
        <OwlMark class="v-mark" />
        <span>{t('preview.pick')}</span>
      </div>
    );
  }
  if (loading) {
    return <div class="v-empty" style="flex:1"><span>{t('overlay.loading')}</span></div>;
  }
  if (messages.length === 0) {
    return <div class="v-empty" style="flex:1"><span>{t('preview.empty')}</span></div>;
  }
  const picked = manualIds ?? new Set<string>();

  /**
   * Handler unifié de clic sur une ligne. Sans Shift = toggle classique
   * (et l'id devient la nouvelle ancre). Avec Shift = sélection en
   * intervalle entre l'ancre et le clic — `select=true` si l'ancre était
   * cochée (on coche tout l'intervalle), `false` sinon (on décoche).
   *
   * Si Shift est tenu mais qu'aucune ancre n'existe (premier clic du
   * salon), on retombe sur un toggle simple — comme macOS Finder. Pas
   * d'erreur.
   */
  function handleClick(msgId: string, shiftKey: boolean): void {
    if (shiftKey && rangeAnchor.current && rangeAnchor.current !== msgId) {
      const anchorIdx = messages.findIndex((m) => m.id === rangeAnchor.current);
      const targetIdx = messages.findIndex((m) => m.id === msgId);
      if (anchorIdx >= 0 && targetIdx >= 0) {
        const [from, to] = anchorIdx <= targetIdx
          ? [anchorIdx, targetIdx]
          : [targetIdx, anchorIdx];
        const ids = messages.slice(from, to + 1).map((m) => m.id);
        // Le mode (coche / décoche) est dicté par l'état de l'ancre :
        // si l'ancre est cochée → on étend la sélection, sinon → on
        // étend la désélection. Cohérent avec macOS / Gmail.
        const select = picked.has(rangeAnchor.current);
        onSelectRange(ids, select);
        // L'ancre reste sur le PREMIER clic — c'est elle qui détermine
        // l'origine de l'intervalle même après un Shift+clic successif.
        return;
      }
    }
    onToggleMessage(msgId);
    rangeAnchor.current = msgId;
  }

  return (
    <div
      class="v-msglist"
      ref={listRef}
      onScroll={(e) => {
        if ((e.target as HTMLElement).scrollTop < 120) loadOlder();
      }}
    >
      {loadingMore && <div class="v-msg-more">{t('overlay.loading')}</div>}
      {done && <div class="v-msg-more">{t('preview.start')}</div>}
      {messages.map((m, i) => {
        const prev = messages[i - 1];
        const grouped = Boolean(
          prev
          && prev.author.id === m.author.id
          && Date.parse(m.timestamp) - Date.parse(prev.timestamp) < 7 * 60_000,
        );
        return (
          <MessageRow
            key={m.id}
            message={m}
            grouped={grouped}
            index={i}
            highlighted={
              zones.length > 0
              && messageMatchesZones(m, zones, channel.id, zoneMode)
            }
            checked={picked.has(m.id)}
            onToggle={(shiftKey) => handleClick(m.id, shiftKey)}
          />
        );
      })}
    </div>
  );
}

/** Widget flottant affiché quand l'overlay est réduit (bas-droite). */
function MiniWidget({
  controller,
  onExpand,
}: {
  controller: RemoteController;
  onExpand: () => void;
}): JSX.Element {
  const running = controller.queue.find((q) => q.status === 'in_progress');
  // Pourcentage fluide quand l'estimation totale par messages est dispo
  // (cf. ExportRunner.preCount). Sinon repli sur channels — moins fluide
  // mais robuste si le pré-comptage a échoué (perms, salon trop gros).
  const pct = running
    ? (running.estimatedMessages && running.estimatedMessages > 0
        ? Math.min(100, Math.round((running.messages / running.estimatedMessages) * 100))
        : running.channelsTotal > 0
          ? Math.round((running.channelsDone / running.channelsTotal) * 100)
          : 0)
    : 0;
  return (
    <div class="v-mini" onClick={onExpand} title={t('mini.open')}>
      <div class="v-mini-hd">
        <span class="v-logo"><OwlMark class="v-mark" />Vespry</span>
        <span class="v-muted" style="font-size:12px;display:flex;align-items:center">
          {running ? `${pct}%` : <IconExpand />}
        </span>
      </div>
      <div class="v-mini-sub">
        {running
          ? `${running.guildName} · ${running.messages.toLocaleString()} msg`
          : t('mini.no_export')}
      </div>
      {running && (
        <div class="v-bar"><i style={`width:${pct}%`} /></div>
      )}
    </div>
  );
}

/** Anime un entier 0 → `target` en ~900 ms (ease-out cubique). */
function useCountUp(target: number): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (target <= 0) {
      setValue(0);
      return undefined;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return undefined;
    }
    let raf = 0;
    const start = performance.now();
    const step = (now: number): void => {
      const p = Math.min(1, (now - start) / 900);
      setValue(Math.round(target * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return value;
}

/** Phrase d'accroche du prochain palier — le moteur de motivation. */
function nextMilestoneLine(feed: DonorFeed): string {
  const nm = feed.nextMilestone;
  if (!nm) return t('wall.next_done');
  const tier = t(nm.key);
  return nm.remaining <= 1
    ? t('wall.next_one', { tier })
    : t('wall.next', { n: nm.remaining, tier });
}

/** Une puce du bandeau défilant — remerciement simple ou palier décroché. */
function DonorChip({ donor }: { donor: Donor }): JSX.Element {
  const who = donor.name ?? t('wall.thanks_anon');
  if (donor.milestone) {
    return (
      <span class="v-chip v-chip--ms" title={t(donor.milestone)}>
        <IconSparkle class="v-chip-spark" />
        <span class="v-chip-name">
          {t('wall.milestone', { name: who, tier: t(donor.milestone) })}
        </span>
      </span>
    );
  }
  return (
    <span class="v-chip">
      <span class="v-chip-av">{who.slice(0, 1).toUpperCase()}</span>
      <span class="v-chip-name">
        {donor.name ? t('wall.thanks', { name: donor.name }) : t('wall.thanks_anon')}
      </span>
      {donor.message && <span class="v-chip-msg">“{donor.message}”</span>}
    </span>
  );
}

/** Couleurs des confettis — palette crépuscule. */
const CONFETTI_COLORS = ['#6c5ce0', '#ec6a93', '#8b7be8', '#f0b54a', '#b3a6e6'];

/** Cycle entre plusieurs lignes toutes les ~5 s. Une seule ligne → pas de cycle. */
function useRotatingLine(lines: string[]): string {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (lines.length <= 1) return undefined;
    const id = window.setInterval(
      () => setI((n) => (n + 1) % lines.length),
      5200,
    );
    return () => window.clearInterval(id);
  }, [lines.length]);
  return lines[i % Math.max(1, lines.length)] ?? '';
}

/** Date relative courte et lisible. */
function relativeTime(ms: number): string {
  const days = Math.floor((Date.now() - ms) / 86_400_000);
  if (days <= 0) return t('wall.today');
  if (days === 1) return t('wall.yesterday');
  return t('wall.days_ago', { n: days });
}

/**
 * Lignes de motivation du footer — UNIQUEMENT des affirmations vraies pour
 * l'état courant. La ligne de momentum n'entre dans le cycle que s'il y a
 * réellement eu de l'activité : jamais « 0 soutien cette semaine ».
 */
function motivationLines(feed: DonorFeed): string[] {
  const lines: string[] = [nextMilestoneLine(feed)];
  if (feed.nextMilestone) {
    lines.push(t('wall.you_could', { n: feed.nextMilestone.seq }));
  }
  if (feed.weekCount >= 1) {
    lines.push(
      feed.weekCount === 1
        ? t('wall.week_one')
        : t('wall.week', { n: feed.weekCount }),
    );
  } else {
    const last = feed.recent[0];
    if (last && Date.now() - last.createdAt < 30 * 86_400_000) {
      lines.push(t('wall.last', { when: relativeTime(last.createdAt) }));
    }
  }
  return lines;
}

/** Pluie de confettis crépuscule — célèbre un don. Inhibée si reduce-motion. */
function Confetti(): JSX.Element | null {
  const pieces = useMemo(
    () =>
      Array.from({ length: 38 }, () => ({
        left: Math.random() * 100,
        bg:
          CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)]
          ?? '#6c5ce0',
        delay: Math.random() * 0.5,
        dur: 1.9 + Math.random() * 1.5,
        rot: Math.round(Math.random() * 720 - 360),
      })),
    [],
  );
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  return (
    <div class="v-confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <i
          key={i}
          style={`left:${p.left}%;background:${p.bg};animation-delay:${p.delay}s;animation-duration:${p.dur}s;--r:${p.rot}deg`}
        />
      ))}
    </div>
  );
}

/** Toast de remerciement, en bas de l'écran. */
function Toast({ text }: { text: string }): JSX.Element {
  return (
    <div class="v-toast">
      <IconHeart /> {text}
    </div>
  );
}

/**
 * Footer « Mur des soutiens » — pleine largeur, bas de fenêtre.
 *
 * Barre de progression vers le prochain palier, compteur animé, bandeau
 * défilant des remerciements, ligne de motivation rotative (toujours
 * cohérente avec l'état réel), bouton de soutien.
 */
function DonorWall({
  feed,
  credits,
  onSupport,
}: {
  feed: DonorFeed | null;
  credits: Credits | null;
  onSupport: () => void;
}): JSX.Element {
  const total = feed?.total ?? 0;
  const recent = feed?.recent ?? [];
  const shown = useCountUp(total);
  const line = useRotatingLine(feed && total > 0 ? motivationLines(feed) : []);
  const canDonate = Boolean(
    credits
    && (credits.donorApiUrl || credits.koFiUrl || credits.gitHubSponsorsUrl),
  );
  const nm = feed?.nextMilestone ?? null;
  const progressPct = nm ? Math.min(100, (total / nm.seq) * 100) : 100;

  return (
    <div class="v-wall">
      {feed && (
        <div
          class="v-wall-progress"
          style={`width:${progressPct}%`}
          aria-hidden="true"
        />
      )}
      <div class="v-wall-count">
        <OwlMark class="v-mark" />
        {total > 0 ? (
          <span class="v-wall-num">
            <b>{shown.toLocaleString()}</b>{' '}
            {total === 1 ? t('wall.supporter_one') : t('wall.supporters')}
          </span>
        ) : (
          <span class="v-wall-tag">{t('wall.tagline')}</span>
        )}
      </div>

      <div class="v-wall-stream">
        {recent.length > 0 ? (
          <div class="v-ticker">
            <div class="v-ticker-track">
              {recent.map((d, i) => <DonorChip key={`a${i}`} donor={d} />)}
              {recent.map((d, i) => <DonorChip key={`b${i}`} donor={d} />)}
            </div>
          </div>
        ) : (
          <span class="v-wall-hook">
            <IconSparkle class="v-wall-hook-ico" /> {t('wall.first_hook')}
          </span>
        )}
      </div>

      <div class="v-wall-aside">
        <span class="v-wall-ver">v{getVersion()}</span>
        <ReportLink summary="Problem reported from Vespry" log={[]} label={t('report.problem')} />
        {line && <span class="v-wall-next">{line}</span>}
        <button
          class="v-wall-cta"
          onClick={onSupport}
          disabled={!canDonate}
          title={t('wall.cta')}
        >
          <IconHeart /> {t('wall.cta')}
        </button>
      </div>
    </div>
  );
}

/**
 * Crédit éditeur en pied d'overlay. Discret, monoligne, à droite, sous le
 * mur des soutiens. L'année est dynamique : `new Date().getFullYear()` →
 * pas de date périmée si on oublie de bumper en janvier. Texte fixe pour
 * éviter de masquer l'attribution sous une clé i18n traduite (les mentions
 * d'éditeur restent généralement non traduites, comme le copyright).
 */
function Credit(): JSX.Element {
  return (
    <div class="v-credit">
      © {new Date().getFullYear()} L'Atelier de Sam · fait avec passion par Samuel Muselet.
    </div>
  );
}

/**
 * Modale d'avertissement ToS Discord — affichée au **premier export**, puis
 * plus jamais si l'utilisateur a coché « ne plus afficher ».
 *
 * Réécrite le 06/11/2026 (chantier « export discret ») : l'ancien texte
 * disait « rarement sanctionné », devenu faux depuis que Discord sanctionne
 * les exports par compte utilisateur (mars 2026). Le texte dit maintenant ce
 * qui se passe, ce que Vespry fait pour limiter le risque, et qu'il n'existe
 * aucune garantie. Traduit dans les 15 langues : un avertissement qu'on ne
 * comprend pas n'avertit personne.
 */
function ToSModal({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: (remember: boolean) => void;
}): JSX.Element {
  const [remember, setRemember] = useState(true);
  return (
    <div class="v-modal-bd" onClick={onCancel}>
      <div
        class="v-modal v-modal--tos"
        role="dialog"
        aria-modal="true"
        aria-label={t('tos.title')}
        onClick={(e) => e.stopPropagation()}
      >
        <div class="v-tos-title">{t('tos.title')}</div>
        <div class="v-tos-body">
          <p>
            {t('tos.account')}{' '}
            <a href="https://discord.com/terms" target="_blank" rel="noopener noreferrer">
              {t('tos.terms_link')}
            </a>
          </p>
          <p><b>{t('tos.sanctions')}</b></p>
          <p>{t('tos.measures')}</p>
          <p><b>{t('tos.no_guarantee')}</b></p>
          <p>{t('tos.private')}</p>
        </div>
        <label class="v-tos-remember">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember((e.target as HTMLInputElement).checked)}
          />
          <span>{t('tos.remember')}</span>
        </label>
        <div class="v-tos-actions">
          <button class="v-btn v-btn--ghost" onClick={onCancel}>
            {t('tos.cancel')}
          </button>
          <button class="v-btn" onClick={() => onConfirm(remember)}>
            {t('tos.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Modale d'avertissement « gros export ». Sam (2026-05-19) : « il faut
 * que la personne soit avertie quand l'export va être très long ». On
 * affiche au-delà de 8 salons sélectionnés, avant le lancement.
 *
 * L'estimation temporelle est volontairement floue (« plusieurs minutes
 * à plusieurs dizaines de minutes ») — la vraie durée dépend du nombre
 * de messages par salon (inconnu avant pré-comptage) et du profil perf
 * de la machine.
 */
function LargeRunModal({
  messageCount,
  onCancel,
  onConfirm,
}: {
  messageCount: number;
  onCancel: () => void;
  onConfirm: () => void;
}): JSX.Element {
  // Formatage du compteur : > 1000 → « 12 500 » avec séparateurs ;
  // > 100 000 → « 100 000+ » (plafond Discord pas dépassé).
  const display = messageCount.toLocaleString();
  return (
    <div class="v-modal-bd" onClick={onCancel}>
      <div class="v-modal v-modal--tos" onClick={(e) => e.stopPropagation()}>
        <div class="v-tos-title">⏳ {t('large_run.title')}</div>
        <div class="v-tos-body">
          <p>{t('large_run.body', { n: display })}</p>
          <p>{t('large_run.detail')}</p>
          <p><b>{t('large_run.background_ok')}</b></p>
        </div>
        <div class="v-tos-actions">
          <button class="v-btn v-btn--ghost" onClick={onCancel}>
            {t('large_run.cancel')}
          </button>
          <button class="v-btn" onClick={onConfirm}>
            {t('large_run.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Montants prédéfinis du don — étiquettes thématiques crépuscule/hibou. */
const SUPPORT_PRESETS: { cents: number; key: string }[] = [
  { cents: 300, key: 'support.tier_s' },
  { cents: 500, key: 'support.tier_m' },
  { cents: 1000, key: 'support.tier_l' },
];

const MIN_DON_CENTS = 100;
const MAX_DON_CENTS = 100_000;

/** Formate un montant en centimes vers un libellé euros, symbole compris. */
function euros(cents: number): string {
  return formatEuros(cents);
}

/**
 * Modale de soutien — montant, identité optionnelle, puis ouverture de la
 * popup Stripe Checkout. Rendue dans son propre `.v-root` (au-dessus de
 * l'overlay) pour échapper au `overflow:hidden` de la fenêtre.
 */
function SupportModal({
  controller,
  credits,
  theme,
  onClose,
  onWall,
}: {
  controller: RemoteController;
  credits: Credits;
  theme: 'dark' | 'light';
  onClose: () => void;
  onWall: () => void;
}): JSX.Element {
  const [amountCents, setAmountCents] = useState(500);
  const [customEur, setCustomEur] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const [status, setStatus] = useState<'' | 'pending' | 'error'>('');

  const configured = Boolean(credits.donorApiUrl);
  const validAmount = amountCents >= MIN_DON_CENTS && amountCents <= MAX_DON_CENTS;

  function onCustom(value: string): void {
    setCustomEur(value);
    const eur = Number(value.replace(',', '.'));
    if (Number.isFinite(eur) && eur > 0) setAmountCents(Math.round(eur * 100));
  }

  function donate(): void {
    if (!configured || !validAmount || status === 'pending') return;
    // La popup s'ouvre TOUT DE SUITE, sur le geste utilisateur : après le
    // round-trip de messaging, le navigateur la bloquerait.
    const popup = window.open(
      'about:blank',
      'vespry-pay',
      'width=460,height=720,menubar=no,toolbar=no,location=yes',
    );
    setStatus('pending');
    void controller
      .startCheckout({
        amountCents,
        donorName: isPublic ? name.trim() || null : null,
        message: isPublic ? msg.trim() || null : null,
        isPublic,
      })
      .then((url) => {
        if (url) {
          if (popup) popup.location.href = url;
          else window.open(url, 'vespry-pay');
          setStatus('');
        } else {
          popup?.close();
          setStatus('error');
        }
      });
  }

  return (
    <div class="v-root" data-theme={theme}>
      <div
        class="v-modal-bd"
        onClick={(e) => e.target === e.currentTarget && onClose()}
      >
        <div class="v-modal">
          <div class="v-modal-hd">
            <span class="v-logo"><OwlMark class="v-mark" />{t('support.title')}</span>
            <span class="v-close" onClick={onClose} title={t('overlay.close')}>
              <IconClose />
            </span>
          </div>
          <p class="v-modal-intro">{t('support.intro')}</p>

          <div class="v-amts">
            {SUPPORT_PRESETS.map((p) => (
              <button
                key={p.cents}
                class={`v-amt ${amountCents === p.cents && !customEur ? 'on' : ''}`}
                onClick={() => {
                  setAmountCents(p.cents);
                  setCustomEur('');
                }}
              >
                <b>{euros(p.cents)}</b>
                <span>{t(p.key)}</span>
              </button>
            ))}
          </div>
          <div class="v-amt-custom">
            <input
              class="v-input"
              type="number"
              min="1"
              max="1000"
              placeholder={t('support.custom')}
              value={customEur}
              onInput={(e) => onCustom((e.target as HTMLInputElement).value)}
            />
            <span class="v-muted">€</span>
          </div>

          <CheckRow
            on={isPublic}
            onToggle={() => setIsPublic(!isPublic)}
            label={t('support.show_name')}
          />
          {isPublic && (
            <div class="v-filter-inputs">
              <input
                class="v-input"
                type="text"
                maxLength={48}
                placeholder={t('support.name_ph')}
                value={name}
                onInput={(e) => setName((e.target as HTMLInputElement).value)}
              />
              <input
                class="v-input"
                type="text"
                maxLength={280}
                placeholder={t('support.msg_ph')}
                value={msg}
                onInput={(e) => setMsg((e.target as HTMLInputElement).value)}
              />
            </div>
          )}

          <button
            class="v-btn v-modal-pay"
            disabled={!configured || !validAmount || status === 'pending'}
            onClick={donate}
          >
            {status === 'pending'
              ? t('support.processing')
              : configured
                ? t('support.pay', { amount: euros(amountCents) })
                : t('credits.donate_soon')}
          </button>
          {status === 'error' && (
            <div class="v-modal-err">{t('support.error')}</div>
          )}
          <div class="v-modal-secured">
            <IconHeart /> {t('support.secured')}
          </div>

          {(credits.koFiUrl || credits.gitHubSponsorsUrl) && (
            <div class="v-modal-alt">
              <span class="v-muted">{t('support.or')}</span>
              {credits.koFiUrl && (
                <span
                  class="v-link"
                  onClick={() => window.open(credits.koFiUrl, '_blank', 'noopener')}
                >
                  Ko-fi
                </span>
              )}
              {credits.gitHubSponsorsUrl && (
                <span
                  class="v-link"
                  onClick={() =>
                    window.open(credits.gitHubSponsorsUrl, '_blank', 'noopener')
                  }
                >
                  <IconGitHub /> GitHub Sponsors
                </span>
              )}
            </div>
          )}
          <span class="v-link v-modal-wall" onClick={onWall}>
            {t('support.wall_link')}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Panneau Soutiens — appel au don, mur des soutiens complet, contributeurs. */
function CreditsPanel({
  onBack,
  credits,
  feed,
  onSupport,
}: {
  onBack: () => void;
  credits: Credits | null;
  feed: DonorFeed | null;
  /** Ouvre la modale de don (Stripe Checkout), la même que le mur. */
  onSupport: () => void;
}): JSX.Element {
  const contributors = credits?.contributors ?? [];
  const recent = feed?.recent ?? [];
  const total = feed?.total ?? 0;

  return (
    <div class="v-credits">
      <span class="v-link" onClick={onBack}>{t('credits.back')}</span>
      <div class="v-credits-hd">
        <h2><OwlMark class="v-mark" />{t('credits.title')}</h2>
        <p class="v-intro">{t('credits.intro')}</p>
      </div>
      {/* Bouton principal : Stripe Checkout, par la même modale que le mur.
          GitHub Sponsors (ouvert le 17/12/2026) apparaît dans cette modale
          comme lien secondaire, parce que credits.json le renseigne ; Ko-fi
          n'a jamais été ouvert. Jamais un bouton « bientôt » mort ici. */}
      <div class="v-donate-row">
        <button
          class="v-donate"
          disabled={!credits?.donorApiUrl}
          onClick={onSupport}
        >
          <IconHeart /> {t('wall.cta')}
        </button>
      </div>
      <div class="v-cred-grid">
        {/* carte Mur des soutiens */}
        <div class="v-cred-card">
          <h3><IconHeart /> {t('credits.wall_title')}</h3>
          {total > 0 && (
            <div class="v-cred-total">{t('credits.total', { n: total })}</div>
          )}
          {recent.length > 0 ? (
            <ul class="v-cred-list">
              {recent.map((d) => (
                <li key={d.seq} class={d.milestone ? 'v-cred-ms' : ''}>
                  <span class="v-avatar">
                    {d.milestone
                      ? <IconSparkle />
                      : (d.name ?? '?').slice(0, 1).toUpperCase()}
                  </span>
                  <span class="v-cred-who">
                    {d.name ?? t('wall.thanks_anon')}
                    {d.message && <span class="v-cred-msg">“{d.message}”</span>}
                  </span>
                  {d.milestone && <span class="v-role">{t(d.milestone)}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <div class="v-cred-empty">{t('credits.no_donors')}</div>
          )}
        </div>
        {/* carte Contributeurs */}
        <div class="v-cred-card">
          <h3>{t('credits.contributors')}</h3>
          {contributors.length > 0 ? (
            <ul class="v-cred-list">
              {contributors.map((c) => (
                <li key={c.name}>
                  <span class="v-avatar">{c.name.slice(0, 1).toUpperCase()}</span>
                  <span class="v-cred-who">{c.name}</span>
                  <span class="v-role">{c.role}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div class="v-cred-empty">{t('credits.none_yet')}</div>
          )}
        </div>
      </div>
      <Credit />
    </div>
  );
}

function ExportQueue({ controller }: { controller: RemoteController }): JSX.Element {
  const [open, setOpen] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const { queue } = controller;
  const active = queue.filter((q) => q.status === 'in_progress').length;

  function toggle(id: string): void {
    const next = new Set(expanded);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpanded(next);
  }

  if (queue.length === 0) return <></>;
  return (
    <div class="v-queue">
      <div class="v-q-hd" onClick={() => setOpen(!open)}>
        {open ? <IconChevronDown /> : <IconChevronRight />}
        {t('queue.title', { n: queue.length, a: active })}
      </div>
      {open && (
        <div class="v-q-body">
          {queue.map((item) => (
            <TaskCard
              key={item.runId}
              item={item}
              expanded={expanded.has(item.runId)}
              onToggle={() => toggle(item.runId)}
              onDownload={() => void downloadWithTemplate(controller, item)}
              onResume={() => controller.resume(item.runId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Arrêt repris tout seul à l'ouverture d'un onglet Discord : pas de bouton
 * « Reprendre » (il n'aurait rien à émettre sans onglet). `no-client` garde
 * son bouton : l'onglet est là, et si la reprise automatique tarde (client
 * jamais prêt), l'utilisateur ne doit pas rester sans issue (Codex M4).
 */
function isAutoResumeStop(item: QueueItemView): boolean {
  return item.stopReason === 'no-tab';
}

/**
 * Ce que l'export fait en ce moment, et combien de temps il reste. Sans elle,
 * la lenteur voulue (cf. Pacer) passait pour un blocage (retour du 21/12/2026).
 */
function ProgressNote({ item }: { item: QueueItemView }): JSX.Element {
  const why = item.waiting === 'rest' ? 'progress.rest'
    : item.waiting === 'rate-limit' ? 'progress.rate'
      : item.waiting === 'media' ? 'progress.media'
        : item.messages === 0 ? 'progress.starting' : 'progress.pace';
  const minutes = item.etaMs === null ? null : Math.round(item.etaMs / 60_000);
  return (
    <p class="v-task-note">
      {minutes !== null && (
        <><b>{minutes < 1 ? t('progress.eta_soon') : t('progress.eta', { n: minutes })}</b>{' · '}</>
      )}
      {t(why)}
    </p>
  );
}

function TaskCard({
  item,
  expanded,
  onToggle,
  onDownload,
  onResume,
}: {
  item: QueueItemView;
  expanded: boolean;
  onToggle: () => void;
  onDownload: () => void;
  onResume: () => void;
}): JSX.Element {
  // Même règle que MiniWidget : préfère le ratio messages/estimation
  // quand dispo, sinon retombe sur channelsDone/channelsTotal.
  const pct = item.estimatedMessages && item.estimatedMessages > 0
    ? Math.min(100, Math.round((item.messages / item.estimatedMessages) * 100))
    : item.channelsTotal > 0
      ? Math.round((item.channelsDone / item.channelsTotal) * 100)
      : 0;
  const done = item.status === 'completed' || item.status === 'partial';

  return (
    <div class="v-task">
      <div class="v-task-main">
        <span class="v-nm">{item.guildName}</span>
        <span class={`v-st v-st--${item.status}`}>{t(`status.${item.status}`)}</span>
        <span class="v-task-n">
          {item.messages.toLocaleString()}
          {!done && item.estimatedMessages ? ` / ${item.estimatedMessages.toLocaleString()}` : ''}{' '}
          {/* L'allemand garde la majuscule de ses noms. */}
          {currentLocale() === 'de' ? t('stat.messages') : t('stat.messages').toLowerCase()}
        </span>
        <div class="v-bar">
          <i class={done ? 'ok' : ''} style={`width:${done ? 100 : pct}%`} />
        </div>
        {item.status === 'paused' && !isAutoResumeStop(item) && (
          <button type="button" class="v-btn v-dl" onClick={onResume}>{t('queue.resume')}</button>
        )}
        {item.status === 'failed' && (
          <ReportLink
            summary="Export failed"
            log={item.log}
            names={[item.guildName]}
            channelNames={item.channelNames ?? []}
            label={t('report.this')}
          />
        )}
        {/* Le bouton reste offert quand le zip n'est plus en mémoire (tâche
            reconstruite au démarrage) : le clic le refait depuis le
            checkpoint. Avant, ces tâches restaient « Préparation… » pour
            toujours (essai réel du 06/11/2026). */}
        {done && !item.zipPacking && !item.zipUnavailable && (
          <button type="button" class="v-btn v-dl" onClick={onDownload}>
            <IconDownload />{t('queue.download')}
          </button>
        )}
        {done && item.zipPacking && (
          /* Attente explicite pendant la fabrication du paquet : sans elle,
             une barre verte à 100 % sans bouton faisait croire à un plantage. */
          <span class="v-exp v-exp--ghost" title={t('queue.zipping')}>
            ⏳ {t('queue.zipping')}
          </span>
        )}
        {done && item.zipUnavailable && (
          <span class="v-exp v-exp--ghost" title={t('queue.zip_unavailable')}>
            🔒 {t('queue.zip_unavailable')}
          </span>
        )}
        <button type="button" class="v-exp" aria-expanded={expanded} onClick={onToggle}>
          {expanded ? t('queue.details_hide') : t('queue.details_show')}
        </button>
      </div>
      {item.status === 'in_progress' && <ProgressNote item={item} />}
      {item.status === 'paused' && item.stopReason && (
        /* Arrêt net : on dit pourquoi, et quoi faire. Sans ça l'utilisateur
           ne voyait que « EN PAUSE » et relançait aussitôt, ce qui est
           exactement le geste à éviter après un refus de Discord. */
        <div class="v-stop-reason" role="status">{t(`stop.${item.stopReason}`)}</div>
      )}
      {done && <ReviewAsk />}
      {expanded && (
        <div class="v-details">
          <div class="v-stats">
            <Stat n={item.messages} k={t('stat.messages')} />
            <Stat n={item.assetsByKind.image} k={t('stat.images')} />
            <Stat n={item.assetsByKind.video} k={t('stat.videos')} />
            <Stat n={item.assetsByKind.audio} k={t('stat.audio')} />
            <Stat n={item.reactions} k={t('stat.reactions')} />
            <Stat n={item.assetsByKind.file} k={t('stat.files')} />
          </div>
          <div class="v-console">
            {item.log.length === 0 && <div class="ln v-muted">{t('queue.waiting')}</div>}
            {item.log.slice(-60).map((line, i) => (
              <div class="ln" key={i}>{line}</div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Lien « Signaler un problème » — ouvre une issue GitHub pré-remplie. */
function ReportLink({
  summary,
  log,
  label,
  names = [],
  channelNames = [],
}: {
  summary: string;
  log: string[];
  label: string;
  /** Noms à masquer dans le rapport public (nom du serveur). */
  names?: readonly string[];
  /** Noms exacts des salons de la tâche, masqués en entier. */
  channelNames?: readonly string[];
}): JSX.Element {
  const [done, setDone] = useState<'' | ReportOutcome>('');
  function go(e: MouseEvent): void {
    e.stopPropagation();
    void reportProblem(summary, log, names, channelNames).then((r) => {
      setDone(r);
      // Rapport raccourci : laisser le temps de lire qu'il est dans le presse-papier.
      setTimeout(() => setDone(''), r === 'issue-truncated' ? 8000 : 3000);
    });
  }
  return (
    <span class="v-link" onClick={go}>
      {done === 'clipboard'
        ? t('report.copied')
        : done === 'issue'
          ? t('report.opened')
          : done === 'issue-truncated'
            ? t('report.truncated')
            : label}
    </span>
  );
}

/** Une seule demande d'avis par page, même si plusieurs exports se terminent (règles : ui/review.ts). */
let reviewAskedThisPage = false;

function ReviewAsk(): JSX.Element | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (reviewAskedThisPage) return;
    const browser = detectStoreBrowser(navigator.userAgent, 'browser_specific_settings' in chrome.runtime.getManifest());
    const candidate = REVIEW_URLS[browser];
    void chrome.storage.local.get(REVIEW_KEY).then((r) => {
      const state = parseReviewState(r[REVIEW_KEY]);
      if (reviewAskedThisPage || !shouldAskReview(state, candidate)) return;
      reviewAskedThisPage = true;
      void chrome.storage.local.set({ [REVIEW_KEY]: { ...state, shown: state.shown + 1 } });
      setUrl(candidate);
    });
  }, []);
  if (!url) return null;
  const close = (): void => {
    void chrome.storage.local.get(REVIEW_KEY).then((r) =>
      chrome.storage.local.set({ [REVIEW_KEY]: { ...parseReviewState(r[REVIEW_KEY]), done: true } }),
    );
    setUrl(null);
  };
  return (
    <div class="v-review" role="status">
      <a href={url} target="_blank" rel="noopener noreferrer" onClick={close}>★ {t('review.ask')}</a>
      <button type="button" onClick={close}>{t('review.later')}</button>
    </div>
  );
}

function Stat({ n, k }: { n: number; k: string }): JSX.Element {
  return (
    <div class="v-dcell">
      <div class="n">{n.toLocaleString()}</div>
      <div class="k">{k}</div>
    </div>
  );
}
