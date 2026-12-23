import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { Owl } from '../Owl';
import { C, FONT, notch } from '../theme';
import { FeaturePanel, ramp } from '../ui';
import { Dissolve, Pointer, Screen, UI, camera, mid, rectOf } from '../Screen';
import { CRASH as T } from '../timing';
import { AT_CRASH, type Lang, type Strings } from '../strings';

const hash = (a: number, b: number): number => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const BANDS = 9;

/**
 * La vraie file d'export avance, l'onglet plante (l'image se déchire en bandes), la chouette le dit,
 * puis l'export reprend au message près et va jusqu'au bouton « Télécharger ».
 */
export const Crash: React.FC<{ s: Strings; lang: Lang }> = ({ s, lang }) => {
  const frame = useCurrentFrame();
  const run = UI[lang].run.length;
  const res = UI[lang].resume.length;
  const seq = (n: number, from: number, to: number, name: string) => Array.from({ length: n }, (_, i) => [Math.round(from + ((to - from) * i) / (n - 1)), `${name}-${i}`] as const);
  const states = [
    ...seq(run, T.run, T.crash - 4, 'run').map((e, i) => (i === 0 ? ([0, e[1]] as const) : e)),
    // Les deux lignes « reprise » restent lisibles un instant avant que la file reparte.
    [T.back, 'resume-0'] as const,
    ...seq(res - 1, T.resume, T.finish - 2, 'resume').map((e, i) => [e[0], `resume-${i + 1}`] as const),
    [T.finish, 'done'] as const,
  ];
  const dl = mid(rectOf(lang, 'download'));
  const log = rectOf(lang, 'console');
  const base = { sx: 960, sy: 770 };
  const cam = camera([
    { f: 0, x: 580, y: 600, z: 1.5, ...base },
    { f: T.crash, x: 580, y: 604, z: 1.56, ...base },
    { f: T.back, x: 850, y: 628, z: 2.1, ...base, sx: 1120 },
    { f: T.resume, x: 850, y: 628, z: 2.1, ...base, sx: 1120 },
    { f: T.resume + 26, x: 580, y: 600, z: 1.54, ...base },
    { f: T.finish + 6, x: 580, y: 600, z: 1.54, ...base },
    { f: T.download - 2, x: 780, y: 560, z: 2.0, ...base, sx: 1040 },
    { f: 312, x: 780, y: 560, z: 2.03, ...base, sx: 1040 },
  ], frame);
  const glitch = frame >= T.crash && frame < T.dead;
  const dead = frame >= T.dead && frame < T.back;
  const reopen = frame >= T.back ? ramp(frame, T.back, 9) : 1;

  return (
    <AbsoluteFill>
      {!dead ? (
        <Dissolve side="top" from={400} to={500}>
          {glitch
            ? Array.from({ length: BANDS }, (_, i) => {
                const h = 1080 / BANDS;
                const dx = Math.round(((hash(frame >> 1, i) - 0.5) * 260) / 10) * 10;
                return (
                  <div key={i} style={{ position: 'absolute', inset: 0, clipPath: `inset(${i * h}px 0 ${1080 - (i + 1) * h - 1}px 0)`, translate: `${dx}px 0`, filter: hash(i, frame >> 1) > 0.55 ? 'hue-rotate(140deg) saturate(2.4)' : undefined }}>
                    <Screen lang={lang} cam={cam} states={states} fade={0} />
                  </div>
                );
              })
            : <div style={{ position: 'absolute', inset: 0, opacity: reopen, translate: `0 ${Math.round((1 - reopen) * 40)}px` }}><Screen lang={lang} cam={cam} states={states} fade={0}>
                {/* « Reprise » : les deux dernières lignes du vrai journal, encadrées le temps de les lire. */}
                <div style={{ position: 'absolute', left: log[0] + 1, top: log[1] + log[3] - 51, width: log[2] - 2, height: 44, boxShadow: `inset 0 0 0 2px ${C.beak}`, opacity: ramp(frame, T.back + 6, 6) * (1 - ramp(frame, T.resume - 2, 3)) }} />
              </Screen></div>}
        </Dissolve>
      ) : (
        <div style={{ position: 'absolute', left: 260, right: 260, top: 520, height: 440, clipPath: notch(10), background: '#120f19' }}>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 70 }}>
            <div style={{ position: 'relative', translate: `0 ${frame < T.dead + 5 ? -30 : 0}px` }}>
              <Owl cell={16} look={frame < T.dead + 30 ? [0, -1] : [1, 0]} blink={frame >= T.dead + 34 && frame < T.dead + 38} />
            </div>
            <div>
              <div style={{ fontFamily: FONT.pixel, fontSize: 150, lineHeight: 0.95, color: C.red }}>{s.ui.deadH}</div>
              <div style={{ marginTop: 14, fontFamily: FONT.serif, fontSize: 62, color: C.text, opacity: ramp(frame, T.dead + 14, 10) }}>{s.ui.deadP(s.num(AT_CRASH))}</div>
            </div>
          </div>
          <div style={{ position: 'absolute', inset: 0, boxShadow: `inset 0 0 0 6px ${C.red}` }} />
        </div>
      )}
      <FeaturePanel f={s.crash} at={6} wide />
      {frame >= T.finish + 4 ? <Pointer cam={cam} clicks={[T.download]} pts={[[T.finish + 4, 700, 700], [T.download - 3, ...dl], [312, ...dl]]} /> : null}
    </AbsoluteFill>
  );
};
