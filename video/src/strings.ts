/**
 * Textes de la vidéo. Chaque affirmation vient du site (site/src/home-strings.mjs,
 * liste « features ») ou de l'export de démonstration (site/public/demo/) :
 * la vidéo ne promet rien que le site ne dise déjà.
 */
export type Lang = 'en' | 'fr';

export type Feature = { tag: string; title: string; line: string };

export type Strings = {
  tagline: string;
  onlyYou: string;
  history: Feature;
  formats: Feature;
  crash: Feature;
  local: Feature;
  backup: Feature;
  ui: {
    deadH: string;
    deadP: (n: string) => string;
    ready: string;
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
    onlyYou: 'Discord’s own export',
    history: {
      tag: 'The whole conversation',
      title: 'Everyone, not just you',
      line: 'Discord’s own export keeps only the messages you wrote. Vespry saves the whole channel, threads and DMs included.',
    },
    formats: {
      tag: 'Your files, your formats',
      title: 'HTML, JSON,\nCSV, TXT',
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
      deadH: 'Tab crashed',
      deadP: (n) => `${n} messages already on disk`,
      ready: 'Package ready — 48 MB',
      newOnly: (n) => `+${n} new`,
      password: 'AES-256',
      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    },
    end: { badges: 'Free · Open source · No account', stores: 'For Chrome, Firefox and Edge' },
    num: (n) => nf('en').format(n),
  },
  fr: {
    tagline: 'Ton historique Discord, enregistré sur ton ordinateur.',
    onlyYou: 'L’export de Discord',
    history: {
      tag: 'Toute la conversation',
      title: 'Tout le monde, pas que toi',
      line: 'L’export de Discord ne garde que tes messages. Vespry enregistre tout le salon, fils et messages privés compris.',
    },
    formats: {
      tag: 'Tes fichiers, tes formats',
      title: 'HTML, JSON,\nCSV, TXT',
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
      tag: 'Réglé une fois pour toutes',
      title: 'Sauvegardes automatiques',
      line: 'Chaque jour ou chaque semaine, seulement les nouveaux messages.',
    },
    ui: {
      deadH: 'Onglet planté',
      deadP: (n) => `${n} messages déjà sur le disque`,
      ready: 'Paquet prêt — 48 Mo',
      newOnly: (n) => `+${n} nouveaux`,
      password: 'AES-256',
      days: ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'],
    },
    end: { badges: 'Gratuit · Libre · Sans compte', stores: 'Pour Chrome, Firefox et Edge' },
    num: (n) => nf('fr').format(n),
  },
};

/** Messages déjà écrits au moment du plantage (chiffre de l'image de partage du site). */
export const AT_CRASH = 3904;
