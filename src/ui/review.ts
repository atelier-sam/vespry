/**
 * Demande d'avis sur la boutique, après un export réussi.
 *
 * Pourquoi : les avis sont ce qui pèse le plus sur le classement d'une extension dans les boutiques,
 * et un utilisateur content n'y pense jamais seul. Règles, pour rester discret :
 * - affichée sous « Export terminé », jamais pendant un export ;
 * - au plus MAX_SHOWS fois au total, une seule fois par session de page ;
 * - plus jamais après un clic sur le lien ou sur « Plus tard » ;
 * - seulement quand on connaît l'adresse de la fiche du navigateur (Edge : pas encore publiée).
 */

export type StoreBrowser = 'chrome' | 'edge' | 'firefox';

/** Pages d'avis des fiches publiées. `null` = pas de fiche connue, donc pas de demande. */
export const REVIEW_URLS: Readonly<Record<StoreBrowser, string | null>> = {
  chrome: 'https://chromewebstore.google.com/detail/fmlkibelgdmndpeafnjkcijdohphjcpb/reviews',
  firefox: 'https://addons.mozilla.org/firefox/addon/vespry-discord-export/reviews/',
  edge: null,
};

export const REVIEW_KEY = 'vespry.review';
export const MAX_SHOWS = 3;

export interface ReviewState {
  /** Nombre de fois où la demande a été affichée. */
  shown: number;
  /** Lien suivi ou « Plus tard » cliqué : on ne redemande plus. */
  done: boolean;
}

/**
 * Le navigateur d'après le manifeste et l'agent utilisateur. Le build Firefox est le seul à porter
 * `browser_specific_settings` ; Edge est Chromium et se reconnaît à « Edg/ ».
 */
export function detectStoreBrowser(userAgent: string, hasGeckoSettings: boolean): StoreBrowser {
  if (hasGeckoSettings) return 'firefox';
  return /\bEdg\//.test(userAgent) ? 'edge' : 'chrome';
}

/** Lit l'état stocké ; toute valeur inattendue vaut « jamais affichée ». */
export function parseReviewState(raw: unknown): ReviewState {
  if (typeof raw !== 'object' || raw === null) return { shown: 0, done: false };
  const r = raw as Record<string, unknown>;
  const shown = typeof r.shown === 'number' && Number.isFinite(r.shown) && r.shown >= 0 ? Math.floor(r.shown) : 0;
  return { shown, done: r.done === true };
}

export function shouldAskReview(state: ReviewState, url: string | null): url is string {
  return url !== null && !state.done && state.shown < MAX_SHOWS;
}
