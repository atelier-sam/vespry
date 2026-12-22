/**
 * Toutes les durées de la vidéo, en images à 30 i/s. Lu par les scènes ET par scripts/son.mjs :
 * l'image et le son ne peuvent pas se décaler.
 */
export const FPS = 30;
export const SCENES = { opening: 135, history: 215, pick: 240, crash: 312, package: 205, backup: 200, ending: 165 } as const;
/** Une transition dure WIPE images et chevauche deux scènes. */
export const WIPE = 14;
export const DURATION = Object.values(SCENES).reduce((s, n) => s + n, 0) - WIPE * (Object.keys(SCENES).length - 1);

/** Tout le salon : on remonte au premier message, l'export de Discord éteint les autres, Vespry les rallume. */
export const HISTORY = { scrollFrom: 24, scrollTo: 112, dim: 126, light: 168 } as const;
/** Choisir et lancer. */
export const PICK = { ticks: [52, 62, 72, 82], formats: [116, 128], launch: 166 } as const;
/** Plantage : l'écran se déchire, noir, la chouette ; puis la reprise. */
export const CRASH = { run: 12, crash: 112, dead: 122, back: 182, resume: 214, finish: 266, download: 298 } as const;
/** Le .zip tombe, s'ouvre, le fichier HTML en sort et se lit. */
export const PACKAGE = { drop: 16, open: 58, lock: 96, scroll: 84 } as const;
/** Sauvegardes : onglet, serveur, enregistrer ; puis trois nuits passent. */
export const BACKUP = { tab: 34, server: 70, save: 100, nights: [130, 146, 162] } as const;
