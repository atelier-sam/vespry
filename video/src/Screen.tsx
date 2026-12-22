import React from 'react';
import { Easing, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { C } from './theme';
import { BAYER, Cursor } from './ui';
import type { Lang } from './strings';
import en from './ui/en.json';
import fr from './ui/fr.json';

/**
 * La VRAIE fenêtre de Vespry (photographiée état par état, video/capture/stills.mjs), posée dans la
 * nuit et parcourue par une caméra. Samuel (22/12) : « elle ne montre pas du tout la vraie interface ».
 * Toutes les positions sont en pixels CSS de la fenêtre, telles que mesurées dans la page.
 */
export type Rect = readonly [number, number, number, number];
export const UI = { en, fr } as const;
export const WIN = en.win;
export const rectOf = (lang: Lang, name: string): Rect => {
  const r = (UI[lang].rects as Record<string, number[]>)[name];
  if (!r || r.length < 4) throw new Error(`position inconnue : ${name}`);
  return r as unknown as Rect;
};
export const mid = ([x, y, w, h]: Rect): [number, number] => [x + w / 2, y + h / 2];

/** À l'image `f`, le point (x, y) de la fenêtre est au point (sx, sy) de l'image, grossi `z` fois. */
export type Shot = { f: number; x: number; y: number; z: number; sx?: number; sy?: number };
export type Cam = { z: number; left: number; top: number };

const glide = Easing.bezier(0.6, 0, 0.16, 1);
export const camera = (shots: readonly Shot[], f: number): Cam => {
  const full = (s: Shot) => ({ sx: 1330, sy: 540, ...s });
  let a = full(shots[0]!);
  let out = a;
  // Deux clés identiques à la suite = plan fixe ; entre deux clés différentes, la caméra glisse.
  for (const raw of shots.slice(1)) {
    const b = full(raw);
    if (f >= a.f) {
      const k = interpolate(f, [a.f, b.f], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: glide });
      const m = (p: number, q: number) => p + (q - p) * k;
      // Le zoom s'interpole en proportion : sa vitesse paraît constante.
      out = { f, x: m(a.x, b.x), y: m(a.y, b.y), z: a.z * (b.z / a.z) ** k, sx: m(a.sx, b.sx), sy: m(a.sy, b.sy) };
    }
    a = b;
  }
  return { z: out.z, left: out.sx - out.x * out.z, top: out.sy - out.y * out.z };
};

/** États successifs de la fenêtre : [image, fichier]. Fondu de trois images entre deux états. */
export type States = ReadonlyArray<readonly [number, string]>;

const Still: React.FC<{ lang: Lang; name: string; opacity?: number }> = ({ lang, name, opacity = 1 }) => (
  <Img src={staticFile(`ui/${lang}/${name}.png`)} style={{ position: 'absolute', left: 0, top: 0, width: WIN.w, height: WIN.h, opacity, display: 'block' }} />
);

export const Screen: React.FC<{ lang: Lang; cam: Cam; states: States; fade?: number; children?: React.ReactNode; style?: React.CSSProperties }> = ({ lang, cam, states, fade = 3, children, style }) => {
  const frame = useCurrentFrame();
  let i = 0;
  states.forEach(([f], k) => { if (frame >= f) i = k; });
  const cur = states[i]!;
  const prev = i > 0 && fade > 0 && frame < cur[0] + fade ? states[i - 1] : undefined;
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: WIN.w, height: WIN.h, transformOrigin: '0 0', transform: `translate(${cam.left}px, ${cam.top}px) scale(${cam.z})`, borderRadius: 12, overflow: 'hidden', background: C.night, boxShadow: `0 0 0 ${2 / cam.z}px ${C.line}, 0 ${30 / cam.z}px ${90 / cam.z}px rgba(8,6,14,.75)`, ...style }}>
      {prev ? <Still lang={lang} name={prev[1]} /> : null}
      <Still lang={lang} name={cur[1]} opacity={prev ? (frame - cur[0] + 1) / (fade + 1) : 1} />
      {children}
    </div>
  );
};

/** Bord dissous en pixels, dans la trame du ciel : la fenêtre s'efface sous le texte au lieu de le gêner. */
const CELL = 10;
const maskFor = (side: 'left' | 'top', from: number, to: number): string => {
  const n = Math.round((to - from) / CELL);
  let r = '';
  for (let a = 0; a < n; a += 1) for (let b = 0; b < 8; b += 1) {
    const [x, y] = side === 'left' ? [a, b] : [b, a];
    if ((BAYER[(y % 8) * 8 + (x % 8)] ?? 0) < ((a + 0.5) / n) * 64) r += `<rect x='${x}' y='${y}' width='1.02' height='1.02'/>`;
  }
  const [w, h] = side === 'left' ? [n, 8] : [8, n];
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w * CELL}' height='${h * CELL}' viewBox='0 0 ${w} ${h}' shape-rendering='crispEdges'>${r}</svg>`)}")`;
};
export const Dissolve: React.FC<{ side: 'left' | 'top'; from: number; to: number; children: React.ReactNode }> = ({ side, from, to, children }) => {
  const image = `${maskFor(side, from, to)}, linear-gradient(#000, #000)`;
  const position = side === 'left' ? `${from}px 0, ${to}px 0` : `0 ${from}px, 0 ${to}px`;
  const repeat = side === 'left' ? 'repeat-y, no-repeat' : 'repeat-x, no-repeat';
  return <div style={{ position: 'absolute', inset: 0, maskImage: image, WebkitMaskImage: image, maskPosition: position, WebkitMaskPosition: position, maskRepeat: repeat, WebkitMaskRepeat: repeat, maskSize: 'auto, 1920px 1080px', WebkitMaskSize: 'auto, 1920px 1080px' }}>{children}</div>;
};

/** Souris : passe par des points de la fenêtre, suit la caméra, s'enfonce au clic avec une onde carrée. */
export const Pointer: React.FC<{ cam: Cam; pts: ReadonlyArray<readonly [number, number, number]>; clicks: readonly number[] }> = ({ cam, pts, clicks }) => {
  const frame = useCurrentFrame();
  const first = pts[0]!;
  let [x, y] = [first[1], first[2]];
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    if (frame < a[0]) break;
    const k = interpolate(frame, [a[0], b[0]], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.5, 0, 0.15, 1) });
    // Légère courbe : une main ne va pas en ligne droite.
    const arc = Math.sin(Math.PI * k) * Math.min(26, Math.hypot(b[1] - a[1], b[2] - a[2]) * 0.09);
    x = a[1] + (b[1] - a[1]) * k + arc;
    y = a[2] + (b[2] - a[2]) * k - arc;
  }
  const px = cam.left + x * cam.z;
  const py = cam.top + y * cam.z;
  const last = [...clicks].reverse().find((c) => frame >= c);
  const age = last === undefined ? 99 : frame - last;
  const ring = 16 + age * 9;
  return (
    <>
      {age < 9 ? <div style={{ position: 'absolute', left: px - ring, top: py - ring, width: ring * 2, height: ring * 2, boxShadow: `inset 0 0 0 6px ${C.beak}`, opacity: 1 - age / 9 }} /> : null}
      <Cursor x={px} y={py} press={age < 4} />
    </>
  );
};
