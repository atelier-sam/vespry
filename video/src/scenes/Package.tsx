import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { C, FONT, notch } from '../theme';
import { FeaturePanel, Scrim, ramp } from '../ui';
import { UI } from '../Screen';
import { PACKAGE as T } from '../timing';
import type { Lang, Strings } from '../strings';

/** Archive en pixels : un dossier ambre ; le curseur de sa fermeture éclair descend et l'ouvre. */
const COLS = 14;
const ROWS = 14;
const Zip: React.FC<{ size: number; open: number }> = ({ size, open }) => {
  const at = Math.round(1 + open * 9);
  const cell = (x: number, y: number): string | null => {
    const tab = y === 0;
    if (tab ? x > 5 : false) return null;
    const edge = x === 0 || x === COLS - 1 || y === 0 || y === ROWS - 1 || (y === 1 && x > 5);
    if (edge) return (x === 0 || x === COLS - 1) && (y === 0 || y === ROWS - 1) ? null : C.ink;
    if (x === 9 || x === 10) {
      if (y === at || y === at + 1) return C.text;
      if (y < at) return C.night;
      return (x + y) % 2 ? C.ink : '#ffd98a';
    }
    return y === 1 || y === 2 ? '#ffd98a' : y >= ROWS - 3 ? '#d9952f' : C.beak;
  };
  return (
    <svg width={size} height={(size * ROWS) / COLS} viewBox={`0 0 ${COLS} ${ROWS}`} shapeRendering="crispEdges" style={{ display: 'block' }}>
      {Array.from({ length: COLS * ROWS }, (_, i) => { const c = cell(i % COLS, Math.floor(i / COLS)); return c ? <rect key={i} x={i % COLS} y={Math.floor(i / COLS)} width={1.02} height={1.02} fill={c} /> : null; })}
    </svg>
  );
};

const PAGE = { left: 850, top: 80, w: 1000, bar: 70 };

/** Le .zip tombe, sa fermeture descend, et le VRAI fichier HTML de l'export en sort puis défile. */
export const Package: React.FC<{ s: Strings; lang: Lang }> = ({ s, lang }) => {
  const frame = useCurrentFrame();
  const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
  // Chute par paliers de deux images, puis un tassement : le même mouvement que la chouette du début.
  const fall = interpolate(Math.floor(frame / 2) * 2, [2, T.drop], [-760, 0], { ...clamp, easing: Easing.bezier(0.5, 0, 0.75, 0) });
  const squash = frame >= T.drop && frame < T.drop + 4 ? 14 : 0;
  const open = interpolate(frame, [T.drop + 14, T.open], [0, 1], clamp);
  const go = interpolate(frame, [T.open, T.open + 26], [0, 1], { ...clamp, easing: Easing.bezier(0.6, 0, 0.1, 1) });
  const lock = ramp(frame, T.lock, 10);
  const size = 330 - go * 170;
  const zx = 1350 - 165 + go * (1690 - 1185);
  const zy = 250 + go * (840 - 250);
  const { w, h } = UI[lang].export;
  // La page est cadrée sur ses messages, à gauche : à la largeur entière, son texte serait illisible en vidéo.
  const k = (PAGE.w / w) * 1.38;
  const view = 1080 - PAGE.top - PAGE.bar;
  // Lecture : un arrêt sur la première image, puis deux coups de molette doux.
  const p = interpolate(frame, [T.scroll + 16, 205], [0, 1], { ...clamp, easing: Easing.bezier(0.45, 0, 0.35, 1) });
  const scroll = p * Math.min(h * k - view, 2100);
  const name = lang === 'fr' ? 'croquis.html' : 'sketches.html';

  return (
    <AbsoluteFill>
      <Scrim />
      {go > 0 ? (
        <div style={{ position: 'absolute', left: PAGE.left, top: PAGE.top, width: PAGE.w, height: 1080 - PAGE.top, translate: `0 ${Math.round((1 - go) * 700)}px`, opacity: Math.min(1, go * 3), scale: `${0.35 + go * 0.65}`, transformOrigin: '50% 40%', borderRadius: '14px 14px 0 0', overflow: 'hidden', background: C.night, boxShadow: `0 0 0 3px ${C.line}, 0 30px 90px rgba(8,6,14,.75)` }}>
          <div style={{ height: PAGE.bar, background: C.bg, display: 'flex', alignItems: 'center', gap: 14, padding: '0 26px', fontFamily: FONT.pixelMono, fontSize: 28, color: C.text }}>
            {[C.red, C.beak, C.green].map((c) => <span key={c} style={{ width: 18, height: 18, background: c }} />)}
            <span style={{ marginLeft: 16 }}>{name}</span>
          </div>
          <div style={{ position: 'relative', height: view, overflow: 'hidden' }}>
            <Img src={staticFile(`ui/${lang}/export.png`)} style={{ position: 'absolute', left: 0, top: 0, width: w * k, height: h * k, translate: `0 ${-scroll}px`, display: 'block' }} />
          </div>
        </div>
      ) : null}
      <div style={{ position: 'absolute', left: zx, top: zy, translate: `0 ${fall + squash}px`, filter: `drop-shadow(0 14px 0 rgba(24,20,32,.55))` }}>
        <Zip size={size} open={open} />
        {go < 1 ? <div style={{ position: 'absolute', top: '108%', left: '50%', translate: '-50% 0', whiteSpace: 'nowrap', textAlign: 'center', opacity: ramp(frame, T.drop + 4, 10) * (1 - ramp(frame, T.open - 2, 8)) }}>
          <div style={{ fontFamily: FONT.pixelMono, fontSize: 48, color: C.text, marginTop: 24 }}>studio-kitsune.zip</div>
          <div style={{ fontFamily: FONT.pixelMono, fontSize: 34, color: C.green, marginTop: 10 }}>{s.ui.ready}</div>
        </div> : null}
        <div style={{ position: 'absolute', right: -34, bottom: -22, opacity: lock, scale: `${0.5 + lock * 0.5}`, fontFamily: FONT.pixel, fontSize: 50, lineHeight: 1, color: C.ink, background: C.green, padding: '8px 16px 4px', clipPath: notch(4), whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 12 }}>
          <svg width={28} height={35} viewBox="0 0 8 10" shapeRendering="crispEdges"><path d="M2 0h4v1h1v3h1v6H0V4h1V1h1zM2 2v2h4V2z" fill={C.ink} fillRule="evenodd" /></svg>
          {s.ui.password}
        </div>
      </div>
      <FeaturePanel f={s.local} at={6} />
    </AbsoluteFill>
  );
};
