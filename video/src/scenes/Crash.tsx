import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { Owl } from '../Owl';
import { C, FONT, notch } from '../theme';
import { Card, FeaturePanel, Scrim, ramp } from '../ui';
import { AT_CRASH, COUNTS, TOTAL, type Strings } from '../strings';

/**
 * L'export tourne, l'onglet plante (image déchirée, chouette qui sursaute),
 * puis l'export reprend à son point de sauvegarde et va au bout.
 */
const CRASH = 100;
const DEAD = 110;
const BACK = 172;
const FINISH = 248;
const L = 860;
const T = 130;
const W = 940;
const H = 820;

const ease = Easing.bezier(0.45, 0, 0.55, 1);
const countAt = (f: number): number => {
  if (f < BACK) return Math.round(interpolate(f, [8, CRASH], [0, AT_CRASH], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease }));
  return Math.round(interpolate(f, [BACK + 10, FINISH], [AT_CRASH, TOTAL], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease }));
};
const hash = (a: number, b: number): number => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

type Line = { at: number; text: string; kind: 'batch' | 'done' | 'resume' };

export const Crash: React.FC<{ s: Strings }> = ({ s }) => {
  const frame = useCurrentFrame();
  const count = countAt(frame);
  const dead = frame >= DEAD && frame < BACK;
  const glitch = frame >= CRASH && frame < DEAD;
  const finished = frame >= FINISH;

  // Journal : une ligne par lot de 100 messages, une par salon fini, deux à la reprise.
  const lines: Line[] = [];
  let start = 0;
  COUNTS.forEach((n, i) => {
    const c = s.channels[i] ?? '';
    for (let k = 100; k < n; k += 100) lines.push({ at: start + k, text: s.ui.logBatch(c, 100), kind: 'batch' });
    lines.push({ at: start + n, text: s.ui.logDone(c, s.num(n)), kind: 'done' });
    start += n;
  });
  if (frame >= BACK) lines.push({ at: AT_CRASH + 0.1, text: s.ui.reopened, kind: 'resume' });
  if (frame >= BACK + 8) lines.push({ at: AT_CRASH + 0.2, text: s.ui.resumed, kind: 'resume' });
  const shown = lines.filter((l) => l.at <= count + 0.25).sort((a, b) => a.at - b.at).slice(-12);

  const SEG = 30;
  const segs = Math.floor((count / TOTAL) * SEG);
  const badge = finished ? { t: s.ui.done, bg: C.green } : { t: s.ui.running, bg: C.beak };

  // Plantage : la carte tremble et se découpe en bandes décalées.
  const shake = glitch ? Math.round((hash(frame, 3) - 0.5) * 60) : 0;
  const reopen = frame >= BACK ? ramp(frame, BACK, 10) : 1;

  let prefix = 0;
  return (
    <AbsoluteFill>
      <Scrim />
      <FeaturePanel f={s.crash} at={6} />
      {!dead ? (
        <Card style={{ left: L + shake, top: T, width: W, height: H, opacity: reopen, filter: glitch ? `hue-rotate(${Math.round(hash(frame, 9) * 180)}deg) saturate(1.6)` : undefined }}>
          <div style={{ height: 96, display: 'flex', alignItems: 'center', padding: '0 34px', borderBottom: `4px solid ${C.line}`, background: C.night }}>
            <span style={{ fontFamily: FONT.sans, fontWeight: 700, fontSize: 38, color: C.text }}>{s.server}</span>
            <span style={{ marginLeft: 'auto', fontFamily: FONT.mono, fontWeight: 700, fontSize: 28, letterSpacing: 2, color: C.ink, background: badge.bg, padding: '6px 16px' }}>{badge.t}</span>
          </div>
          <div style={{ position: 'absolute', top: 96, left: 0, width: 360, bottom: 170, borderRight: `4px solid ${C.line}`, padding: '28px 30px', display: 'flex', flexDirection: 'column', gap: 30 }}>
            {COUNTS.map((n, i) => {
              const got = Math.max(0, Math.min(n, count - prefix));
              prefix += n;
              const full = got >= n;
              return (
                <div key={i}>
                  <div style={{ display: 'flex', fontFamily: FONT.mono, fontSize: 26, color: full ? C.text : C.soft }}>
                    <span># {s.channels[i]}</span>
                    <span style={{ marginLeft: 'auto', color: full ? C.green : C.muted }}>{s.num(n)}</span>
                  </div>
                  <div style={{ height: 8, marginTop: 12, background: C.line }}>
                    <div style={{ height: 8, width: `${(got / n) * 100}%`, background: full ? C.rim : C.beak }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ position: 'absolute', top: 110, left: 390, right: 24, bottom: 180, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 6, overflow: 'hidden' }}>
            {shown.map((l) => (
              <div key={`${l.at}-${l.text}`} style={{ fontFamily: FONT.mono, fontSize: 29, whiteSpace: 'nowrap', color: l.kind === 'resume' ? C.beak : l.kind === 'done' ? C.green : C.soft, fontWeight: l.kind === 'batch' ? 400 : 700 }}>{l.text}</div>
            ))}
          </div>
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 170, borderTop: `4px solid ${C.line}`, background: C.night, padding: '34px 34px 0' }}>
            <div style={{ display: 'flex', gap: 6 }}>
              {Array.from({ length: SEG }, (_, i) => (
                <div key={i} style={{ flex: 1, height: 34, background: i < segs ? (finished ? C.green : C.beak) : C.line }} />
              ))}
            </div>
            <div style={{ marginTop: 22, fontFamily: FONT.mono, fontSize: 34, color: C.soft }}>
              <b style={{ color: C.text }}>{s.num(count)}</b> / {s.num(TOTAL)} {s.ui.messages}
            </div>
          </div>
          {glitch
            ? Array.from({ length: 7 }, (_, i) => (
                <div key={i} style={{ position: 'absolute', left: Math.round((hash(frame, i) - 0.5) * 200), right: 0, top: Math.round(hash(i, frame) * H), height: 10 + Math.round(hash(frame + i, 5) * 50), background: i % 2 ? C.red : C.accent, mixBlendMode: 'screen', opacity: 0.75 }} />
              ))
            : null}
        </Card>
      ) : (
        <Card border={C.red} style={{ left: L, top: T, width: W, height: H, background: '#120f19', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 26 }}>
          <div style={{ translate: `0 ${frame < DEAD + 6 ? -24 : 0}px` }}>
            <svg width={24} height={60} viewBox="0 0 2 5" shapeRendering="crispEdges" style={{ display: 'block', margin: '0 auto 14px' }}>
              <rect x={0} y={0} width={2} height={3} fill={C.red} />
              <rect x={0} y={4} width={2} height={1} fill={C.red} />
            </svg>
            <Owl cell={12} look={[0, -1]} />
          </div>
          <div style={{ fontFamily: FONT.pixel, fontSize: 120, lineHeight: 1, color: C.red }}>{s.ui.deadH}</div>
          <div style={{ fontFamily: FONT.sans, fontWeight: 600, fontSize: 44, color: C.soft }}>{s.ui.deadP(s.num(AT_CRASH))}</div>
        </Card>
      )}
    </AbsoluteFill>
  );
};
