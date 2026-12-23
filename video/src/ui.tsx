import React from 'react';
import { Easing, interpolate, useCurrentFrame } from 'remotion';
import type { TransitionPresentation, TransitionPresentationComponentProps } from '@remotion/transitions';
import { C, EASE_OUT, FONT, notch } from './theme';
import type { Feature } from './strings';

const out = Easing.bezier(...EASE_OUT);

/** 0 → 1 entre deux images, avec la courbe de sortie du site. */
export const ramp = (frame: number, from: number, dur: number, ease: (t: number) => number = out): number =>
  interpolate(frame, [from, from + dur], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease });

/** Entrée : monte de `dy` pixels et apparaît. */
export const enter = (frame: number, from: number, dy = 28, dur = 14): React.CSSProperties => {
  const p = ramp(frame, from, dur);
  return { opacity: p, translate: `0 ${Math.round((1 - p) * dy)}px` };
};

/**
 * Panneau de fonctionnalité, à gauche de chaque scène : une étiquette ambre,
 * un titre en police pixel, une phrase. Les trois arrivent l'un après l'autre.
 * `wide` : en bandeau au-dessus de l'image, quand l'interface a besoin de toute la largeur.
 */
export const FeaturePanel: React.FC<{ f: Feature; at?: number; out?: number; wide?: boolean; style?: React.CSSProperties }> = ({ f, at = 6, out: leave, wide = false, style }) => {
  const frame = useCurrentFrame();
  const gone = leave === undefined ? 0 : ramp(frame, leave, 10);
  return (
    <div style={{ position: 'absolute', left: 120, top: 0, bottom: 0, width: 640, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 28, opacity: 1 - gone, ...(wide ? { width: 1700, top: 74, bottom: undefined, gap: 18 } : null), ...style }}>
      <div style={{ ...enter(frame, at), alignSelf: 'flex-start', fontFamily: FONT.pixelMono, fontSize: 30, letterSpacing: 1, color: C.ink, background: C.beak, padding: '10px 18px 8px', clipPath: notch(4), textTransform: 'uppercase' }}>
        {f.tag}
      </div>
      <div style={{ ...enter(frame, at + 5, 34), fontFamily: FONT.pixel, fontSize: 112, lineHeight: 0.92, whiteSpace: 'pre-line', color: C.text, textShadow: `0 6px 0 ${C.night}` }}>{f.title}</div>
      <div style={{ ...enter(frame, at + 11, 24), fontFamily: FONT.serif, fontSize: 60, lineHeight: 1.12, color: C.text, textWrap: 'pretty', textShadow: `0 3px 0 ${C.night}` }}>{f.line.split(/(AES-256)/).map((t, i) => (t === 'AES-256' ? <span key={i} style={{ whiteSpace: 'nowrap' }}>{t}</span> : t))}</div>
    </div>
  );
};

/** Voile sombre sous le texte : sans lui, la dernière ligne se perdait dans les sapins. */
export const Scrim: React.FC<{ opacity?: number }> = ({ opacity = 0.62 }) => (
  <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(90deg, rgba(24,20,32,${opacity}) 0%, rgba(24,20,32,${opacity * 0.85}) 38%, rgba(24,20,32,0) 62%)` }} />
);

/** Flèche de souris en pixels. */
const ARROW = ['X.........', 'XX........', 'XWX.......', 'XWWX......', 'XWWWX.....', 'XWWWWX....', 'XWWWWWX...', 'XWWWWWWX..', 'XWWWWWWWX.', 'XWWWWXXXXX', 'XWWXWX....', 'XWX.XWX...', 'XX..XWX...', '.....XWX..', '.....XX...'];
export const Cursor: React.FC<{ x: number; y: number; press?: boolean }> = ({ x, y, press = false }) => (
  <svg width={48} height={72} viewBox="0 0 10 15" shapeRendering="crispEdges" style={{ position: 'absolute', left: x, top: y, scale: press ? '0.88' : '1', transformOrigin: '0 0', filter: `drop-shadow(4px 6px 0 rgba(24,20,32,.6))` }}>
    {ARROW.flatMap((row, j) => [...row].map((c, i) => (c === '.' ? null : <rect key={`${i}-${j}`} x={i} y={j} width={1.02} height={1.02} fill={c === 'X' ? C.ink : C.text} />)))}
  </svg>
);

/**
 * Transition « trame de Bayer » : la scène suivante apparaît par cases,
 * dans l'ordre de la même trame que le ciel. Même vocabulaire que le reste.
 */
export const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
const COLS = 32;
const ROWS = 18;

const PixelWipeView: React.FC<TransitionPresentationComponentProps<Record<string, never>>> = ({ children, presentationDirection, presentationProgress }) => {
  // Les scènes sont transparentes sur le ciel : celle qui part doit s'effacer case par case, sinon les deux textes se mêlent.
  const leaving = presentationDirection === 'exiting';
  const lim = presentationProgress * 64;
  let rects = '';
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) if (((BAYER[(y % 8) * 8 + (x % 8)] ?? 0) < lim) !== leaving) rects += `<rect x='${x}' y='${y}' width='1.02' height='1.02'/>`;
  }
  const mask = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${COLS} ${ROWS}' preserveAspectRatio='none' shape-rendering='crispEdges'>${rects}</svg>`)}")`;
  return <div style={{ position: 'absolute', inset: 0, maskImage: mask, WebkitMaskImage: mask, maskSize: '100% 100%', WebkitMaskSize: '100% 100%' }}>{children}</div>;
};

export const pixelWipe = (): TransitionPresentation<Record<string, never>> => ({ component: PixelWipeView, props: {} });
