import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { C, FONT, notch } from '../theme';
import { FeaturePanel, Scrim, ramp } from '../ui';
import { Dissolve, Screen, UI, WIN, camera } from '../Screen';
import { HISTORY as T } from '../timing';
import type { Lang, Strings } from '../strings';

/** Zone de l'aperçu dans la fenêtre normale : le fil y défile sous l'en-tête et au-dessus du pied. */
const LIST = { x: 300, y: 112, w: 524, h: 614 };

/** Messages écrits par Kitsune (« toi ») dans la conversation de démonstration. */
const MINE = [1, 3, 8];

/**
 * Le vrai aperçu remonte d'aujourd'hui jusqu'au « début de l'historique ». Puis l'export de Discord
 * éteint tout ce que les autres ont écrit ; Vespry le rallume.
 */
export const History: React.FC<{ s: Strings; lang: Lang }> = ({ s, lang }) => {
  const frame = useCurrentFrame();
  const { msgs } = UI[lang].history;
  const last = msgs[msgs.length - 1]!.rect as number[];
  const bottom = last[1]! + last[3]! + 16 - LIST.y - LIST.h;
  const up = interpolate(frame, [T.scrollFrom, T.scrollTo], [bottom, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.5, 0, 0.12, 1) });
  const dim = ramp(frame, T.dim, 12) * (1 - ramp(frame, T.light, 12));
  const glow = ramp(frame, T.light, 8) * (1 - ramp(frame, T.light + 22, 16));
  const only = frame < T.light - 2;
  const pop = only ? ramp(frame, T.dim, 10) : ramp(frame, T.light, 10);
  const cam = camera([
    { f: 0, x: 470, y: 392, z: 1.16 },
    { f: 34, x: 470, y: 392, z: 1.16 },
    { f: 84, x: 562, y: 372, z: 1.86 },
    { f: 215, x: 562, y: 378, z: 1.94 },
  ], frame);
  const rise = Math.round((1 - ramp(frame, 0, 26)) * 260);

  return (
    <AbsoluteFill>
      <Scrim />
      <Dissolve side="left" from={760} to={880}>
        <div style={{ position: 'absolute', inset: 0, translate: `0 ${rise}px` }}>
          <Screen lang={lang} cam={cam} states={[[0, 'pick-0']]}>
            <div style={{ position: 'absolute', left: LIST.x, top: LIST.y, width: LIST.w, height: LIST.h, overflow: 'hidden', background: '#2a2536' }}>
              <div style={{ position: 'absolute', left: -LIST.x, top: -LIST.y - up, width: WIN.w, height: UI[lang].history.h }}>
                <Img src={staticFile(`ui/${lang}/history.png`)} style={{ width: WIN.w, height: UI[lang].history.h, display: 'block' }} />
                {msgs.map((m, i) => {
                  const [x, y, w, h] = m.rect as [number, number, number, number];
                  const mine = MINE.includes(i);
                  return mine
                    ? <div key={i} style={{ position: 'absolute', left: x - 6, top: y - 5, width: w + 8, height: h + 10, boxShadow: `inset 0 0 0 2px ${C.rim}`, background: 'rgba(108,92,224,.16)', opacity: dim }} />
                    : <div key={i} style={{ position: 'absolute', left: x - 6, top: y - 4, width: w + 8, height: h + 8, background: dim > 0.02 ? '#2a2536' : undefined, boxShadow: dim > 0.02 ? undefined : `inset 0 0 0 2px ${C.green}`, opacity: dim > 0.02 ? dim * 0.93 : glow }} />;
                })}
              </div>
            </div>
          </Screen>
        </div>
      </Dissolve>
      <FeaturePanel f={s.history} at={8} />
      {frame >= T.dim ? (
        <div style={{ position: 'absolute', right: 70, bottom: 70, opacity: pop, translate: `0 ${Math.round((1 - pop) * 30)}px`, fontFamily: FONT.pixel, fontSize: 76, lineHeight: 1, padding: '14px 30px 10px', clipPath: notch(6), color: C.ink, background: only ? C.red : C.green }}>{only ? s.onlyYou : 'Vespry'}</div>
      ) : null}
    </AbsoluteFill>
  );
};
