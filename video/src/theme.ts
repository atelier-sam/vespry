/**
 * Couleurs et polices : celles du site (site/src/site.css) et de l'extension,
 * pour que la vidéo, la fiche et le site soient un même monde.
 */
export const C = {
  night: '#181420',
  alt: '#221d2e',
  bg: '#2a2536',
  line: '#40384f',
  text: '#f4ebd4',
  soft: '#c9c1dc',
  muted: '#9991b3',
  owl: '#5d4eae',
  accent: '#6c5ce0',
  rim: '#b3a6e6',
  beak: '#f0b54a',
  ink: '#1f1a33',
  green: '#5fd39b',
  red: '#ff8494',
} as const;

/*
 * Polices. Samuel (22/12) : le texte courant en Mona Sans « vraiment très basique » ; le titre
 * en Jersey 10 et l'adresse en chasse fixe lui vont. D'où : Jersey 10 pour les titres, Instrument
 * Serif (fine, élégante, en contraste avec le pixel) pour les phrases, Departure Mono (chasse fixe
 * dessinée en pixels) pour les étiquettes. Mona Sans reste pour les interfaces dessinées.
 */
export const FONT = {
  pixel: '"Jersey 10", "Mona Sans", system-ui, sans-serif',
  serif: '"Instrument Serif", Georgia, serif',
  pixelMono: '"Departure Mono", ui-monospace, monospace',
  sans: '"Mona Sans", system-ui, sans-serif',
  mono: 'ui-monospace, "DejaVu Sans Mono", Menlo, Consolas, monospace',
} as const;

/** Courbe de sortie du site (--ease-out). */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;

/** Coins crantés d'un pixel, comme les cartes du site (--notch). */
export const notch = (px: number): string =>
  `polygon(0 ${px}px, ${px}px ${px}px, ${px}px 0, calc(100% - ${px}px) 0, calc(100% - ${px}px) ${px}px, 100% ${px}px, 100% calc(100% - ${px}px), calc(100% - ${px}px) calc(100% - ${px}px), calc(100% - ${px}px) 100%, ${px}px 100%, ${px}px calc(100% - ${px}px), 0 calc(100% - ${px}px))`;
