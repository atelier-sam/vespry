import { describe, expect, it } from 'vitest';
import { DEFAULT_SIZE, MIN_SIZE, clampSize, parseSize } from './window-size';

describe('taille de la fenêtre', () => {
  it('garde la taille de départ sur un écran ordinaire, sans l’étaler sur un grand', () => {
    expect(clampSize(DEFAULT_SIZE, { width: 1440, height: 900 })).toEqual(DEFAULT_SIZE);
    expect(clampSize(DEFAULT_SIZE, { width: 3840, height: 2160 })).toEqual(DEFAULT_SIZE);
  });
  it('tient dans un petit écran, même sous le minimum', () => {
    expect(clampSize(DEFAULT_SIZE, { width: 1024, height: 640 })).toEqual({ width: 976, height: 592 });
    expect(clampSize(DEFAULT_SIZE, { width: 800, height: 500 })).toEqual({ width: 752, height: 452 });
  });
  it('ne descend pas sous le lisible et ne dépasse pas l’écran', () => {
    const screen = { width: 1920, height: 1080 };
    expect(clampSize({ width: 10, height: 10 }, screen)).toEqual(MIN_SIZE);
    expect(clampSize({ width: 9999, height: 9999 }, screen)).toEqual({ width: 1872, height: 1032 });
  });
  it('ignore un enregistrement abîmé', () => {
    for (const bad of [null, undefined, 'x', {}, { width: '9', height: 9 }, { width: NaN, height: 9 }, { width: -1, height: 9 }]) {
      expect(parseSize(bad)).toBeNull();
    }
    expect(parseSize({ width: 1000, height: 700 })).toEqual({ width: 1000, height: 700 });
  });
});
