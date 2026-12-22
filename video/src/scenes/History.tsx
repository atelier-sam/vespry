import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { C, FONT, notch } from '../theme';
import { Card, FeaturePanel, Scrim, ramp } from '../ui';
import type { Msg, Strings } from '../strings';

const AVATAR: Record<Msg['who'], string> = { sora: '201', kitsune: '202', tanuki: '203', nami: '204' };
const NAME: Record<Msg['who'], string> = { sora: 'Sora', kitsune: 'Kitsune', tanuki: 'Tanuki', nami: 'Nami' };
const TINT: Record<Msg['who'], string> = { sora: '#8fd3ff', kitsune: '#ffb86b', tanuki: '#9be38a', nami: '#d9a6ff' };

const Row: React.FC<{ m: Msg; dim: number; you: string; glow: number }> = ({ m, dim, you, glow }) => {
  const mine = m.who === 'kitsune';
  return (
    <div style={{ display: 'flex', gap: 24, padding: '18px 36px', opacity: mine ? 1 : 1 - dim * 0.88, background: mine ? `rgba(108,92,224,${0.18 * dim})` : `rgba(95,211,155,${0.1 * glow})` }}>
      <Img src={staticFile(`demo/avatar_1100000000000000${AVATAR[m.who]}.png`)} style={{ width: 76, height: 76, borderRadius: 38, imageRendering: 'pixelated', flex: 'none' }} />
      <div style={{ minWidth: 0 }}>
        <div style={{ fontFamily: FONT.sans, fontWeight: 700, fontSize: 34, color: TINT[m.who] }}>
          {NAME[m.who]}
          {mine && dim > 0.05 ? <span style={{ marginLeft: 14, fontSize: 24, color: C.ink, background: C.rim, padding: '2px 10px', opacity: dim }}>{you}</span> : null}
        </div>
        <div style={{ fontFamily: FONT.sans, fontWeight: 500, fontSize: 36, lineHeight: 1.3, color: C.text }}>
          {m.text}
          {m.emoji ? <Img src={staticFile(`demo/emoji_${m.emoji}_1100000000000000${m.emoji === 'renard' ? '301' : m.emoji === 'lanterne' ? '302' : '303'}.png`)} style={{ width: 40, height: 40, marginLeft: 10, verticalAlign: '-6px', imageRendering: 'pixelated' }} /> : null}
        </div>
        {m.image ? <Img src={staticFile('demo/forest.png')} style={{ marginTop: 14, height: 250, imageRendering: 'pixelated', clipPath: notch(6) }} /> : null}
      </div>
    </div>
  );
};

/** Des années de messages défilent, puis « l'export de Discord » éteint ceux des autres ; Vespry les rallume. */
export const History: React.FC<{ s: Strings }> = ({ s }) => {
  const frame = useCurrentFrame();
  const ROW = 4; // tours de la liste : assez pour donner l'idée des années
  const list = Array.from({ length: ROW }, () => s.chat).flat();
  // Défilement qui accélère puis freine sur « aujourd'hui ».
  const scroll = interpolate(frame, [10, 92], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.65, 0, 0.25, 1) });
  // Hauteur d'un tour de liste (cinq lignes de texte et une image), mesurée sur le rendu.
  const travel = 1050 * (ROW - 1);
  const month = s.months[Math.min(s.months.length - 1, Math.floor(scroll * (s.months.length - 1) + 0.0001))] ?? '';
  const dim = ramp(frame, 104, 12) * (1 - ramp(frame, 140, 10));
  const glow = ramp(frame, 140, 8) * (1 - ramp(frame, 165, 12));
  const label = frame < 138 ? s.onlyYou : 'Vespry';
  const labelOn = ramp(frame, 104, 8);

  return (
    <AbsoluteFill>
      <Scrim />
      <FeaturePanel f={s.history} at={8} />
      <Card style={{ left: 860, top: 110, width: 940, height: 860 }}>
        <div style={{ height: 96, display: 'flex', alignItems: 'center', gap: 16, padding: '0 36px', borderBottom: `4px solid ${C.line}`, fontFamily: FONT.sans, fontSize: 38, fontWeight: 700, color: C.text }}>
          <span style={{ color: C.muted }}>#</span>
          {s.channels[0]}
          <span style={{ marginLeft: 'auto', fontFamily: FONT.pixel, fontWeight: 400, fontSize: 40, color: C.ink, background: C.beak, padding: '2px 14px', clipPath: notch(4) }}>{month}</span>
        </div>
        {/* Fenêtre de défilement sous l'en-tête : les messages n'y passent jamais par-dessus. */}
        <div style={{ position: 'absolute', top: 100, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
          <div style={{ translate: `0 ${-Math.round(scroll * travel)}px` }}>
            {list.map((m, i) => (
              <Row key={i} m={m} dim={dim} glow={glow} you={s.you} />
            ))}
          </div>
        </div>
        {/* Étiquette qui dit quelle vue on regarde. */}
        <div style={{ position: 'absolute', right: 30, bottom: 30, opacity: labelOn, fontFamily: FONT.pixel, fontSize: 48, padding: '6px 20px 2px', clipPath: notch(4), color: C.ink, background: frame < 138 ? C.red : C.green }}>{label}</div>
      </Card>
    </AbsoluteFill>
  );
};
