/**
 * Textes de la vidéo. Chaque affirmation vient du site (site/src/home-strings.mjs,
 * liste « features ») ou de l'export de démonstration (site/public/demo/) :
 * la vidéo ne promet rien que le site ne dise déjà.
 */
export type Lang = 'en' | 'fr';

export type Feature = { tag: string; title: string; line: string };

export type Msg = {
  who: 'sora' | 'kitsune' | 'nami' | 'tanuki';
  text: string;
  image?: 'forest';
  /** Émoji du serveur (image de la démo) : les émojis Unicode n'ont pas de police dans le rendu Linux. */
  emoji?: 'renard' | 'lanterne' | 'hibou';
};

export type Strings = {
  tagline: string;
  server: string;
  channels: readonly [string, string, string, string];
  months: readonly string[];
  chat: readonly Msg[];
  onlyYou: string;
  you: string;
  history: Feature;
  formats: Feature;
  crash: Feature;
  local: Feature;
  backup: Feature;
  ui: {
    channelsHead: string;
    format: string;
    media: string;
    mediaKinds: readonly [string, string, string, string];
    launch: string;
    running: string;
    done: string;
    messages: string;
    logBatch: (c: string, n: number) => string;
    logDone: (c: string, n: string) => string;
    deadH: string;
    deadP: (n: string) => string;
    reopened: string;
    resumed: string;
    ready: string;
    every: string;
    daily: string;
    weekly: string;
    newOnly: (n: string) => string;
    password: string;
    days: readonly string[];
  };
  end: { badges: string; stores: string };
  num: (n: number) => string;
};

const nf = (l: string) => new Intl.NumberFormat(l === 'fr' ? 'fr-FR' : 'en-US');

export const STRINGS: Record<Lang, Strings> = {
  en: {
    tagline: 'Your Discord history, saved on your computer.',
    server: 'Studio Kitsune',
    channels: ['sketches', 'animation', 'music', 'general'],
    months: ['May 2019', 'Jan 2020', 'Aug 2021', 'Mar 2023', 'Nov 2024', 'Today'],
    chat: [
      { who: 'sora', text: 'First picture of the forest level', image: 'forest' },
      { who: 'kitsune', text: 'Love it! The lantern could reach a little further.', emoji: 'lanterne' },
      { who: 'nami', text: 'I’m starting from this photo for the animations.' },
      { who: 'sora', text: 'It’s already stuck in my head', emoji: 'renard' },
      { who: 'tanuki', text: '@Kitsune the walk runs on four frames' },
      { who: 'kitsune', text: 'Six people have played it', emoji: 'hibou' },
    ],
    onlyYou: 'Discord’s own export',
    you: 'you',
    history: {
      tag: 'The whole conversation',
      title: 'Everyone, not just you',
      line: 'Discord’s own export keeps only the messages you wrote. Vespry saves the whole channel, threads and DMs included.',
    },
    formats: {
      tag: 'Your files, your formats',
      title: 'HTML, JSON, CSV, TXT',
      line: 'With the pictures, videos, voice messages and files. No message limit.',
    },
    crash: {
      tag: 'Survives a crash',
      title: 'Close the tab halfway',
      line: 'It picks up exactly where it stopped. Nothing to start over.',
    },
    local: {
      tag: 'Stays with you',
      title: 'One .zip on your disk',
      line: 'Everything stays on your computer. Add an AES-256 password if you like.',
    },
    backup: {
      tag: 'Set it and forget it',
      title: 'Automatic backups',
      line: 'Every day or every week, only the new messages.',
    },
    ui: {
      channelsHead: 'Channels',
      format: 'Export format',
      media: 'Media to download',
      mediaKinds: ['Images', 'Videos', 'Audio', 'Files'],
      launch: 'Launch export',
      running: 'RUNNING',
      done: 'DONE',
      messages: 'messages',
      logBatch: (c, n) => `#${c} · +${n} msg`,
      logDone: (c, n) => `✓ #${c} — ${n} msg`,
      deadH: 'Tab crashed',
      deadP: (n) => `${n} messages already on disk`,
      reopened: '↻ Discord tab open — resuming',
      resumed: '↻ Export resumed from its saved checkpoint',
      ready: 'Package ready — 48 MB',
      every: 'Backup',
      daily: 'Every day',
      weekly: 'Every week',
      newOnly: (n) => `+${n} new`,
      password: 'AES-256',
      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    },
    end: { badges: 'Free · Open source · No account', stores: 'For Chrome and Firefox' },
    num: (n) => nf('en').format(n),
  },
  fr: {
    tagline: 'Ton historique Discord, enregistré sur ton ordinateur.',
    server: 'Studio Kitsune',
    channels: ['croquis', 'animation', 'musique', 'général'],
    months: ['mai 2019', 'janv. 2020', 'août 2021', 'mars 2023', 'nov. 2024', 'Aujourd’hui'],
    chat: [
      { who: 'sora', text: 'Première image du niveau de la forêt', image: 'forest' },
      { who: 'kitsune', text: 'Trop beau ! La lanterne pourrait éclairer plus loin.', emoji: 'lanterne' },
      { who: 'nami', text: 'Pour les animations, je pars de cette photo.' },
      { who: 'sora', text: 'Je l’ai déjà dans la tête', emoji: 'renard' },
      { who: 'tanuki', text: '@Kitsune la marche tourne sur quatre images' },
      { who: 'kitsune', text: 'On a fait jouer six personnes', emoji: 'hibou' },
    ],
    onlyYou: 'L’export de Discord',
    you: 'toi',
    history: {
      tag: 'Toute la conversation',
      title: 'Tout le monde, pas que toi',
      line: 'L’export de Discord ne garde que tes messages. Vespry enregistre tout le salon, fils et messages privés compris.',
    },
    formats: {
      tag: 'Tes fichiers, tes formats',
      title: 'HTML, JSON, CSV, TXT',
      line: 'Avec les images, vidéos, messages vocaux et fichiers. Sans limite de messages.',
    },
    crash: {
      tag: 'Résiste au plantage',
      title: 'Ferme l’onglet en plein export',
      line: 'Il reprend exactement là où il s’était arrêté. Rien à recommencer.',
    },
    local: {
      tag: 'Ça reste chez toi',
      title: 'Un .zip sur ton disque',
      line: 'Tout reste sur ton ordinateur. Ajoute un mot de passe AES-256 si tu veux.',
    },
    backup: {
      tag: 'Une fois réglé, on n’y pense plus',
      title: 'Sauvegardes automatiques',
      line: 'Chaque jour ou chaque semaine, seulement les nouveaux messages.',
    },
    ui: {
      channelsHead: 'Salons',
      format: 'Format d’export',
      media: 'Médias à télécharger',
      mediaKinds: ['Images', 'Vidéos', 'Audio', 'Fichiers'],
      launch: 'Lancer l’export',
      running: 'EN COURS',
      done: 'TERMINÉ',
      messages: 'messages',
      logBatch: (c, n) => `#${c} · +${n} msg`,
      logDone: (c, n) => `✓ #${c} — ${n} msg`,
      deadH: 'Onglet planté',
      deadP: (n) => `${n} messages déjà sur le disque`,
      reopened: '↻ Onglet Discord ouvert — reprise',
      resumed: '↻ Export repris depuis son point de sauvegarde',
      ready: 'Paquet prêt — 48 Mo',
      every: 'Sauvegarde',
      daily: 'Chaque jour',
      weekly: 'Chaque semaine',
      newOnly: (n) => `+${n} nouveaux`,
      password: 'AES-256',
      days: ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'],
    },
    end: { badges: 'Gratuit · Libre · Sans compte', stores: 'Pour Chrome et Firefox' },
    num: (n) => nf('fr').format(n),
  },
};

/** Messages par salon (ceux de la démonstration du site : 12 480 en tout). */
export const COUNTS = [1204, 2310, 2486, 6480] as const;
export const TOTAL = COUNTS.reduce((s, n) => s + n, 0);
/** Messages déjà écrits au moment du plantage (chiffre de l'image de partage du site). */
export const AT_CRASH = 3904;
