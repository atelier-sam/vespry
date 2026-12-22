import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { Owl } from '../Owl';
import { C, FONT, notch } from '../theme';
import { FeaturePanel, Scrim, ramp } from '../ui';
import { Dissolve, Pointer, Screen, camera, mid, rectOf } from '../Screen';
import { BACKUP as T } from '../timing';
import type { Lang, Strings } from '../strings';

/** Nouveaux messages de trois nuits : petits nombres inventés pour l'illustration, comme le serveur. */
const NEW = [38, 12, 54] as const;

/** On règle la sauvegarde dans la vraie fenêtre, puis la chouette s'endort dessus pendant que les nuits passent. */
export const Backup: React.FC<{ s: Strings; lang: Lang }> = ({ s, lang }) => {
  const frame = useCurrentFrame();
  const p = (n: string) => mid(rectOf(lang, n));
  const on = rectOf(lang, 'backup.on');
  const cam = camera([
    { f: 0, x: 470, y: 330, z: 1.2 },
    { f: 14, x: 470, y: 330, z: 1.2 },
    { f: 30, x: 420, y: 250, z: 1.5 },
    { f: 40, x: 420, y: 250, z: 1.5 },
    { f: 62, x: 570, y: 340, z: 1.5, sx: 1360 },
    { f: T.save + 6, x: 570, y: 340, z: 1.5, sx: 1360 },
    { f: T.save + 30, x: 575, y: 300, z: 1.54, sx: 1365 },
    { f: 200, x: 575, y: 298, z: 1.56, sx: 1365 },
  ], frame);
  const asleep = frame >= T.save + 18;
  const cell = 8;
  const owlX = cam.left + (on[0] + on[2] * 0.52) * cam.z;
  const owlY = cam.top + (on[1] + on[3]) * cam.z - 14 * cell;
  const land = ramp(frame, T.save + 4, 14);
  return (
    <AbsoluteFill>
      <Scrim />
      <Dissolve side="left" from={760} to={880}>
        <Screen lang={lang} cam={cam} states={[[0, 'backup-0'], [T.tab, 'backup-1'], [T.server, 'backup-2'], [T.save + 2, 'backup-4']]}>
          {/* La nuit tombe sur les réglages : il n'y a plus rien à faire. */}
          <div style={{ position: 'absolute', left: 0, right: 0, top: on[1] + on[3] + 16, bottom: 0, background: C.night, opacity: ramp(frame, T.save + 18, 16) * 0.82 }} />
        </Screen>
      </Dissolve>
      <FeaturePanel f={s.backup} at={6} />
      {frame >= T.save + 4 ? (
        <>
          <div style={{ position: 'absolute', left: owlX, top: owlY - Math.round((1 - land) * 24) * 14 }}><Owl cell={cell} blink={asleep} wings={land < 0.98 ? (((frame >> 1) % 2) + 1) as 1 | 2 : 0} /></div>
          {asleep ? [0, 1].map((k) => { const a = (frame + k * 20) % 40; return <span key={k} style={{ position: 'absolute', left: owlX + 150 + a * 0.8, top: owlY - 10 - Math.floor(a / 4) * 8, fontFamily: FONT.pixel, fontSize: 40 + a * 0.5, color: C.rim, opacity: Math.min(1, a / 6, (40 - a) / 12) }}>z</span>; }) : null}
          {T.nights.map((f, i) => {
            const k = ramp(frame, f, 12);
            return (
              <div key={f} style={{ position: 'absolute', left: 900 + i * 325, top: 690 - Math.round((1 - k) * 60), width: 295, opacity: k, textAlign: 'center' }}>
                <div style={{ fontFamily: FONT.pixelMono, fontSize: 36, color: C.soft, textTransform: 'uppercase', marginBottom: 14 }}>{s.ui.days[i]}</div>
                <div style={{ fontFamily: FONT.pixel, fontSize: lang === 'fr' ? 58 : 72, lineHeight: 1, color: C.ink, background: C.green, padding: '18px 0 12px', clipPath: notch(6), whiteSpace: 'nowrap' }}>{s.ui.newOnly(String(NEW[i]))}</div>
              </div>
            );
          })}
        </>
      ) : null}
      {frame < T.save + 26 ? (
        <Pointer cam={cam} clicks={[T.tab, T.server, T.save]} pts={[[10, 640, 560], [T.tab - 3, ...p('tab')], [T.tab + 6, ...p('tab')], [T.server - 3, ...p('backup.server')], [T.server + 6, ...p('backup.server')], [T.save - 3, ...p('backup.save')], [T.save + 4, ...p('backup.save')], [T.save + 26, 420, 900]]} />
      ) : null}
    </AbsoluteFill>
  );
};
