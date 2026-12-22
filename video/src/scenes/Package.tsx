import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { C, FONT, notch } from '../theme';
import { Card, FeaturePanel, Scrim, enter, ramp } from '../ui';
import type { Strings } from '../strings';

/** Archive en pixels : un dossier ambre et sa fermeture éclair. */
const ZIP = ['..XXXXXXXX..', '.XAAAAAAAAX.', 'XAAAAAAAAAAX', 'XAAAAZZAAAAX', 'XAAAAZZAAAAX', 'XAAAAZZAAAAX', 'XAAAAZZAAAAX', 'XAAAAZZAAAAX', 'XAAAAZZAAAAX', 'XAAAAZZAAAAX', 'XAAAAZZAAAAX', 'XAAAAAAAAAAX', 'XAAAAAAAAAAX', '.XXXXXXXXXX.'];
const COL: Record<string, string> = { X: C.ink, A: C.beak, Z: C.text };
const Zip: React.FC<{ size: number }> = ({ size }) => (
  <svg width={size} height={(size * 14) / 12} viewBox="0 0 12 14" shapeRendering="crispEdges" style={{ flex: 'none' }}>
    {ZIP.flatMap((r, y) => [...r].map((c, x) => (c === '.' ? null : <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={COL[c]} />)))}
  </svg>
);

const KIND: Record<string, string> = { html: '#ff9e64', json: '#8fd3ff', csv: '#9be38a', txt: C.soft, png: '#d9a6ff', jpg: '#d9a6ff', ogg: '#ffd36b', mp4: '#ff8494' };

/** Le .zip arrive, s'ouvre, et ses dossiers se déplient : les noms sont ceux de l'export de démonstration. */
export const Package: React.FC<{ s: Strings }> = ({ s }) => {
  const frame = useCurrentFrame();
  const [a, b, c, d] = s.channels;
  const rows: Array<[number, string]> = [
    [0, 'html/'],
    [1, `${a}.html`], [1, `${b}.html`], [1, `${c}.html`], [1, `${d}.html`],
    [0, 'json/ · csv/ · txt/'],
    [0, 'media/'],
    [1, 'forest.png'], [1, 'reference.jpg'],
    [0, 'audio/'], [1, 'voice-message.ogg'],
    [0, 'video/'], [1, 'walk.mp4'],
  ];
  const drop = ramp(frame, 4, 14);
  const lock = ramp(frame, 104, 10);

  return (
    <AbsoluteFill>
      <Scrim />
      <FeaturePanel f={s.local} at={6} />
      <Card style={{ left: 860, top: 130, width: 940, height: 820 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 30, padding: '40px 44px 30px', borderBottom: `4px solid ${C.line}`, background: C.night }}>
          <div style={{ position: 'relative', translate: `0 ${Math.round((1 - drop) * -60)}px`, opacity: drop }}>
            <Zip size={108} />
            {/* Cadenas : le mot de passe facultatif. */}
            <div style={{ position: 'absolute', right: -26, bottom: -14, scale: `${0.6 + lock * 0.4}`, opacity: lock, fontFamily: FONT.mono, fontWeight: 700, fontSize: 22, color: C.ink, background: C.green, padding: '4px 10px', clipPath: notch(3) }}>
              <svg width={16} height={20} viewBox="0 0 8 10" shapeRendering="crispEdges" style={{ marginRight: 8, verticalAlign: '-2px' }}>
                <path d="M2 0h4v1h1v3h1v6H0V4h1V1h1zM2 2v2h4V2z" fill={C.ink} fillRule="evenodd" />
              </svg>
              {s.ui.password}
            </div>
          </div>
          <div style={enter(frame, 10)}>
            <div style={{ fontFamily: FONT.mono, fontWeight: 700, fontSize: 40, color: C.text }}>studio-kitsune.zip</div>
            <div style={{ fontFamily: FONT.mono, fontSize: 30, color: C.green, marginTop: 8 }}>{s.ui.ready}</div>
          </div>
        </div>
        <div style={{ padding: '22px 44px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {rows.map(([depth, name], i) => {
            const ext = name.split('.').pop() ?? '';
            return (
              <div key={name} style={{ ...enter(frame, 22 + i * 4, 16, 10), paddingLeft: depth * 44, fontFamily: FONT.mono, fontSize: 28, lineHeight: 1.36, color: depth ? C.text : C.muted, fontWeight: depth ? 400 : 700, display: 'flex', alignItems: 'center', gap: 16 }}>
                {depth ? <span style={{ width: 16, height: 16, background: KIND[ext] ?? C.soft, flex: 'none' }} /> : null}
                {name}
              </div>
            );
          })}
        </div>
      </Card>
    </AbsoluteFill>
  );
};
