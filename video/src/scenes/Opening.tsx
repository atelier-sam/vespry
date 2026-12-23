import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { Owl } from '../Owl';
import { C, FONT } from '../theme';
import { enter } from '../ui';
import type { Strings } from '../strings';

/** La chouette tombe du haut de l'image, se pose, cligne, puis le nom s'écrit lettre par lettre. */
export const Opening: React.FC<{ s: Strings }> = ({ s }) => {
  const frame = useCurrentFrame();
  const CELL = 18;
  // Chute par paliers de deux images : un mouvement de jeu vidéo, pas un glissé.
  const fall = interpolate(Math.floor(frame / 2) * 2, [8, 34], [-420, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.5, 0, 0.75, 0) });
  const landed = frame >= 34;
  // Petit tassement à l'atterrissage : une case, deux images.
  const squash = frame >= 34 && frame < 38 ? CELL : 0;
  const wings: 0 | 1 | 2 = landed ? 0 : Math.floor(frame / 3) % 2 === 0 ? 1 : 2;
  const blink = (frame >= 56 && frame < 60) || (frame >= 112 && frame < 116);
  const look: readonly [number, number] = frame >= 90 && frame < 112 ? [1, 0] : frame >= 70 ? [0, 1] : [0, 0];
  const name = 'Vespry';
  const typed = Math.max(0, Math.min(name.length, Math.floor((frame - 44) / 3)));

  return (
    <AbsoluteFill style={{ alignItems: 'center' }}>
      <div style={{ position: 'absolute', top: 150, translate: `0 ${fall + squash}px` }}>
        <Owl cell={CELL} wings={wings} blink={blink} look={look} />
      </div>
      <div style={{ position: 'absolute', top: 470, fontFamily: FONT.pixel, fontSize: 260, lineHeight: 1, color: C.text, textShadow: `0 10px 0 ${C.night}`, letterSpacing: 6 }}>
        {name.slice(0, typed)}
        <span style={{ opacity: typed < name.length && Math.floor(frame / 6) % 2 === 0 ? 1 : 0, color: C.beak }}>_</span>
      </div>
      <div style={{ position: 'absolute', top: 760, ...enter(frame, 66, 24, 16), fontFamily: FONT.serif, fontStyle: 'italic', fontSize: 84, color: C.text, textShadow: `0 4px 0 ${C.night}` }}>{s.tagline}</div>
    </AbsoluteFill>
  );
};
