import { describe, expect, it } from 'vitest';
import { MAX_SHOWS, REVIEW_URLS, detectStoreBrowser, parseReviewState, shouldAskReview } from './review';

const CHROME_UA = 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';
const EDGE_UA = `${CHROME_UA} Edg/131.0`;

describe('detectStoreBrowser', () => {
  it('reconnaît le build Firefox à ses réglages Gecko, quel que soit l’agent', () => {
    expect(detectStoreBrowser(CHROME_UA, true)).toBe('firefox');
  });
  it('distingue Edge de Chrome', () => {
    expect(detectStoreBrowser(EDGE_UA, false)).toBe('edge');
    expect(detectStoreBrowser(CHROME_UA, false)).toBe('chrome');
  });
});

describe('parseReviewState', () => {
  it('rend un état neuf pour toute valeur inattendue', () => {
    for (const raw of [undefined, null, 'x', 3, { shown: -1 }, { shown: Number.NaN }]) {
      expect(parseReviewState(raw)).toEqual({ shown: 0, done: false });
    }
  });
  it('garde un état valide', () => {
    expect(parseReviewState({ shown: 2, done: true })).toEqual({ shown: 2, done: true });
  });
});

describe('shouldAskReview', () => {
  const url = REVIEW_URLS.chrome;
  it('demande tant que la limite n’est pas atteinte', () => {
    expect(shouldAskReview({ shown: 0, done: false }, url)).toBe(true);
    expect(shouldAskReview({ shown: MAX_SHOWS - 1, done: false }, url)).toBe(true);
  });
  it('ne redemande plus après la limite ou un clic', () => {
    expect(shouldAskReview({ shown: MAX_SHOWS, done: false }, url)).toBe(false);
    expect(shouldAskReview({ shown: 0, done: true }, url)).toBe(false);
  });
  it('se tait sans fiche connue (Edge non publié)', () => {
    expect(shouldAskReview({ shown: 0, done: false }, REVIEW_URLS.edge)).toBe(false);
  });
});
