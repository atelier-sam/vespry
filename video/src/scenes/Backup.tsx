import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { Owl } from '../Owl';
import { C, FONT, notch } from '../theme';
import { Card, FeaturePanel, Scrim, ramp } from '../ui';
import type { Strings } from '../strings';

/** Nouveaux messages de chaque jour : petits nombres, inventés pour l'illustration comme le serveur. */
const NEW = [38, 12, 54, 7, 91, 23, 16] as const;

/** Une semaine passe : chaque nuit, une petite sauvegarde des seuls nouveaux messages pendant que la chouette dort. */
export const Backup: React.FC<{ s: Strings }> = ({ s }) => {
  const frame = useCurrentFrame();
  const sweep = (frame - 24) / 12; // un jour toutes les 12 images
  const sleeping = Math.floor(frame / 30) % 4 !== 3;

  return (
    <AbsoluteFill>
      <Scrim />
      <FeaturePanel f={s.backup} at={6} />
      <Card style={{ left: 860, top: 270, width: 940, height: 640 }}>
        <div style={{ height: 104, display: 'flex', alignItems: 'center', gap: 22, padding: '0 34px', borderBottom: `4px solid ${C.line}`, background: C.night }}>
          <span style={{ fontFamily: FONT.sans, fontWeight: 700, fontSize: 38, color: C.text }}>{s.ui.every}</span>
          <div style={{ marginLeft: 'auto', display: 'flex', clipPath: notch(4), boxShadow: `inset 0 0 0 3px ${C.line}` }}>
            <span style={{ fontFamily: FONT.sans, fontWeight: 700, fontSize: 28, padding: '10px 20px', color: C.text, background: C.accent }}>{s.ui.daily}</span>
            <span style={{ fontFamily: FONT.sans, fontWeight: 700, fontSize: 28, padding: '10px 20px', color: C.muted }}>{s.ui.weekly}</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 14, padding: '44px 34px 0' }}>
          {s.ui.days.map((d, i) => {
            const done = sweep >= i + 1;
            const p = ramp(frame, 24 + (i + 1) * 12, 8);
            const today = sweep >= i && sweep < i + 1;
            return (
              <div key={d} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
                <span style={{ fontFamily: FONT.pixel, fontSize: 42, color: today ? C.beak : C.muted, textTransform: 'uppercase' }}>{d}</span>
                <div style={{ width: '100%', height: 230, clipPath: notch(6), background: done ? 'rgba(95,211,155,.14)' : C.bg, boxShadow: `inset 0 0 0 3px ${today ? C.beak : C.line}`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
                  <div style={{ width: 46, height: 56, background: C.beak, boxShadow: `inset 0 0 0 4px ${C.ink}`, opacity: p, translate: `0 ${Math.round((1 - p) * -30)}px`, display: 'grid', placeItems: 'center' }}>
                    <div style={{ width: 8, height: 34, background: C.text }} />
                  </div>
                  <span style={{ fontFamily: FONT.mono, fontWeight: 700, fontSize: 24, color: C.green, opacity: p }}>{s.ui.newOnly(String(NEW[i] ?? 0))}</span>
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ position: 'absolute', right: 40, bottom: 34, display: 'flex', alignItems: 'flex-end', gap: 10 }}>
          {sleeping ? <span style={{ fontFamily: FONT.pixel, fontSize: 44, color: C.rim, translate: `0 ${-(Math.floor(frame / 10) % 3) * 6}px` }}>z</span> : null}
          <Owl cell={7} blink={sleeping} />
        </div>
      </Card>
    </AbsoluteFill>
  );
};
