import React, { useLayoutEffect, useRef } from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';

/**
 * Le ciel du site (site/src/js/10-sky.js, réglage « dusk »), porté pour la vidéo :
 * même trame de Bayer, mêmes sapins, même lune, mêmes lucioles. Différence voulue :
 * tout est une fonction de l'image (`frame`), sans Math.random, car Remotion rend
 * les images dans le désordre et sur plusieurs onglets.
 */
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
/** Taille d'une case du ciel, en pixels de la vidéo. */
export const SKY_CELL = 4;
const STOPS: Array<[number, string]> = [[0, '181420'], [0.18, '221d2e'], [0.4, '2c2445'], [0.58, '3a2f63'], [0.78, '5d4eae'], [0.89, 'a4659f'], [0.95, 'e08a6d'], [1, 'f0b54a']];
const HORIZON = 0.86;
const TREES = [
  { c: '7b5aa8', hi: 'a4659f', base: 0.865, size: 0.085, d: 0.3, seed: 11 },
  { c: '43347a', hi: '5d4eae', base: 0.905, size: 0.13, d: 0.17, seed: 47 },
  { c: '181420', hi: '2f2650', base: 0.985, size: 0.17, d: 0, seed: 29 },
];
/** Position de la lune, en fraction de l'image (reprise par la scène de fin). */
export const MOON = { x: 0.74, y: 0.17 } as const;

const rgb = (hex: string): [number, number, number] => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const pack = (hex: string): number => {
  const [r, g, b] = rgb(hex);
  return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
};
const dither = (x: number, y: number, v: number): boolean => v * 64 > (BAYER[(y & 7) * 8 + (x & 7)] ?? 0);
const seeded = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
/** Hasard reproductible par image : même entrée, même sortie. */
const hash = (a: number, b: number): number => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

type Props = {
  /** Défilement de la forêt, en cases par image (plans proches plus vite). */
  drift?: number;
  /** Étoile filante : image de départ, ou rien. */
  shootingAt?: number;
  style?: React.CSSProperties;
};

export const Sky: React.FC<Props> = ({ drift = 0.06, shootingAt, style }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const ref = useRef<HTMLCanvasElement>(null);
  const w = Math.ceil(width / SKY_CELL);
  const h = Math.ceil(height / SKY_CELL);

  useLayoutEffect(() => {
    const cv = ref.current;
    const cx = cv?.getContext('2d');
    if (!cv || !cx) return;
    const img = cx.createImageData(w, h);
    const px = new Uint32Array(img.data.buffer);
    const set = (x: number, y: number, c: number) => {
      if (x >= 0 && x < w && y >= 0 && y < h) px[y * w + x] = c;
    };

    // Dégradé : aplats larges, trame serrée entre deux.
    const cols = STOPS.map(([, c]) => pack(c));
    for (let y = 0; y < h; y += 1) {
      const p = Math.min(1, y / (h * HORIZON));
      let i = 0;
      while (i < STOPS.length - 2 && p > (STOPS[i + 1]?.[0] ?? 1)) i += 1;
      const a = STOPS[i]?.[0] ?? 0;
      const b = STOPS[i + 1]?.[0] ?? 1;
      const f = clamp(((p - a) / (b - a) - 0.5) / 0.5, 0, 1);
      for (let x = 0; x < w; x += 1) px[y * w + x] = dither(x, y, f) ? (cols[i + 1] ?? 0) : (cols[i] ?? 0);
    }

    // Étoiles, qui scintillent par petits groupes.
    const sr = seeded(77);
    const light = pack('f4ebd4');
    const dim = pack('8f82c9');
    for (let k = 0; k < 150; k += 1) {
      const x = Math.floor(sr() * w);
      const y = Math.floor(sr() ** 1.5 * h * 0.55);
      const big = sr() > 0.88;
      const twinkle = hash(k, Math.floor(frame / 4)) < 0.07;
      set(x, y, twinkle ? dim : light);
      if (big && !twinkle) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) set(x + dx, y + dy, dim);
    }

    // Lune.
    const mx = Math.round(w * MOON.x);
    const my = Math.round(h * MOON.y);
    const R = 16;
    for (let y = -R * 3; y <= R * 3; y += 1) {
      for (let x = -R * 3; x <= R * 3; x += 1) {
        const d = Math.hypot(x, y);
        const inside = d <= R + 0.3 && Math.hypot(x - 8, y + 6) > R - 1.5;
        if (inside) set(mx + x, my + y, pack(Math.hypot(x - 5, y + 3) < R + 0.4 || (x + y) % 9 === 0 ? 'd8cba6' : 'f4ebd4'));
        else if (d > R && dither(mx + x, my + y, (1 - d / (R * 3)) * 0.22)) set(mx + x, my + y, pack('3a2f63'));
      }
    }

    // Étoile filante.
    if (shootingAt !== undefined && frame >= shootingAt && frame < shootingAt + 14) {
      const k = frame - shootingAt;
      const sx = Math.round(w * 0.18 + k * 7);
      const sy = Math.round(h * 0.06 + k * 3.5);
      for (let i = 0; i < 10; i += 1) if (i < 10 - k * 0.6) { set(sx - i * 2, sy - i, light); set(sx - i * 2 - 1, sy - i, light); }
    }

    // Trois plans de sapins, chacun défile à sa vitesse (par cases entières).
    for (const t of TREES) {
      const off = Math.round(frame * drift * (1 - t.d) * 2);
      const r = seeded(t.seed);
      const c = pack(t.c);
      const hi = pack(t.hi);
      const size = Math.max(8, Math.round(h * t.size));
      const ground = (X: number) => Math.round(h * t.base + Math.sin(X / 37 + t.seed) * size * 0.07 + Math.sin(X / 13) * size * 0.03);
      for (let X = -size; X < w + size + off; X += Math.max(2, Math.round(size * (0.16 + r() * 0.42)))) {
        const tall = Math.round(size * (0.5 + r() ** 1.4 * 0.7));
        const tier = Math.max(3, Math.round(tall / (5 + r() * 2)));
        const wide = tall * (0.2 + r() * 0.07);
        const foot = ground(X) + 2;
        const x = X - off;
        for (let k = 0; k < tall; k += 1) {
          const inTier = (k % tier) / tier;
          const half = Math.max(0, Math.round((k / tall) * wide * 0.72 + inTier * wide * 0.42 - (r() > 0.72 ? 1 : 0)));
          const y = foot - tall + k;
          if (x + half < 0 || x - half >= w) continue;
          for (let q = -half; q <= half; q += 1) set(x + q, y, q < -half * 0.25 && dither(X + q, y, 0.5 - (k / tall) * 0.4) ? hi : c);
        }
      }
      for (let x = 0; x < w; x += 1) for (let y = Math.max(0, ground(x + off)); y < h; y += 1) px[y * w + x] = c;

      // Brume entre le deuxième et le premier plan, comme sur le site.
      if (t.d === 0.17) {
        const m = pack('8f7fd0');
        const mid = h * 0.925;
        const half = h * 0.045;
        for (let y = Math.floor(mid - half); y < Math.min(h, mid + half); y += 1) {
          const v = 1 - Math.abs(y - mid) / half;
          for (let x = 0; x < w; x += 1) {
            const n = 0.5 + 0.5 * Math.sin((x + off) / 41 + y / 9) * Math.sin((x + off) / 97 + 2);
            if (dither(x, y, v * n * 0.55)) px[y * w + x] = m;
          }
        }
      }
    }

    // Lucioles : un trajet fixe par luciole, allumée selon une phase.
    for (let i = 0; i < 18; i += 1) {
      const x0 = hash(i, 1) * w;
      const y0 = h * (0.74 + hash(i, 2) * 0.22);
      const x = Math.round((x0 + Math.sin(frame * 0.021 + i) * 18 + frame * 0.08 + w) % w);
      const y = Math.round(y0 + Math.cos(frame * 0.033 + i * 2) * 6);
      const lit = Math.sin(frame * 0.12 + i * 1.7);
      if (lit < -0.2) continue;
      if (lit > 0.6) {
        const halo = pack('8a6a2e');
        set(x - 1, y, halo); set(x + 1, y, halo); set(x, y - 1, halo); set(x, y + 1, halo);
      }
      set(x, y, pack(lit > 0.6 ? 'ffe7ab' : 'b98a3c'));
    }

    cx.putImageData(img, 0, 0);
  }, [frame, w, h, drift, shootingAt]);

  return (
    <canvas
      ref={ref}
      width={w}
      height={h}
      style={{ position: 'absolute', inset: 0, width: w * SKY_CELL, height: h * SKY_CELL, imageRendering: 'pixelated', ...style }}
    />
  );
};
