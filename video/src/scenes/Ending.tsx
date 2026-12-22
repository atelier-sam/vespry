import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { Owl, OWL_CELLS } from '../Owl';
import { C, FONT, notch } from '../theme';
import { enter } from '../ui';
import type { Strings } from '../strings';

/** La chouette traverse la lune en volant et se pose sur le nom. Puis les trois choses à retenir. */
export const Ending: React.FC<{ s: Strings }> = ({ s }) => {
  const frame = useCurrentFrame();
  const CELL = 14;
  const owlW = OWL_CELLS.w * CELL;
  // Par paliers de deux images, comme la chute du début.
  const f = Math.floor(frame / 2) * 2;
  const p = interpolate(f, [0, 64], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.33, 0, 0.2, 1) });
  const x = interpolate(p, [0, 1], [1960, 960 - owlW / 2]);
  const y = interpolate(p, [0, 0.45, 1], [120, 70, 150]);
  const flying = frame < 64;
  const wings: 0 | 1 | 2 = flying ? (Math.floor(frame / 3) % 2 === 0 ? 1 : 2) : 0;
  const blink = frame >= 128 && frame < 132;

  return (
    <AbsoluteFill style={{ alignItems: 'center' }}>
      <div style={{ position: 'absolute', left: x, top: y }}>
        <Owl cell={CELL} wings={wings} blink={blink} look={flying ? [-1, 0] : [0, 1]} />
      </div>
      <div style={{ position: 'absolute', top: 400, ...enter(frame, 58, 30, 16), fontFamily: FONT.pixel, fontSize: 230, lineHeight: 1, color: C.text, textShadow: `0 10px 0 ${C.night}`, letterSpacing: 6 }}>Vespry</div>
      <div style={{ position: 'absolute', top: 640, ...enter(frame, 76), fontFamily: FONT.serif, fontSize: 76, color: C.text, textShadow: `0 4px 0 ${C.night}` }}>{s.end.badges}</div>
      <div style={{ position: 'absolute', top: 752, ...enter(frame, 86), fontFamily: FONT.pixelMono, fontSize: 34, letterSpacing: 1, color: C.soft, textShadow: `0 3px 0 ${C.night}`, textTransform: 'uppercase' }}>{s.end.stores}</div>
      <div style={{ position: 'absolute', top: 840, ...enter(frame, 98), fontFamily: FONT.mono, fontWeight: 700, fontSize: 46, color: C.ink, background: C.beak, padding: '10px 26px', clipPath: notch(5) }}>vespry.atelier-sam.fr</div>
    </AbsoluteFill>
  );
};
