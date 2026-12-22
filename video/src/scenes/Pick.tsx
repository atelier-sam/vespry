import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { Owl } from '../Owl';
import { C, FONT, notch } from '../theme';
import { Card, Cursor, FeaturePanel, Scrim, path, ramp } from '../ui';
import type { Strings } from '../strings';

/** Le panneau Vespry en gros plan : on coche quatre salons, on choisit HTML, on lance. */
const L = 860;
const T = 130;
const ROW0 = T + 96 + 74;
const ROW_H = 78;
const TICK_AT = [22, 34, 46, 58] as const;
const HTML_AT = 84;
const LAUNCH_AT = 128;

const Box: React.FC<{ on: boolean; pop: number }> = ({ on, pop }) => (
  <div style={{ width: 40, height: 40, flex: 'none', clipPath: notch(4), background: on ? C.accent : 'transparent', boxShadow: on ? 'none' : `inset 0 0 0 4px ${C.muted}`, scale: `${1 + pop * 0.3}`, display: 'grid', placeItems: 'center' }}>
    {on ? (
      <svg width={26} height={20} viewBox="0 0 13 10" shapeRendering="crispEdges">
        <path d="M0 5h2v1h1v1h1v1h1V7h1V6h1V5h1V4h1V3h1V2h1V1h1V0h1v3h-1v1h-1v1h-1v1h-1v1H9v1H8v1H7v1H5V9H4V8H3V7H2V6H0z" fill={C.text} />
      </svg>
    ) : null}
  </div>
);

const Chip: React.FC<{ label: string; on: boolean; pop?: number }> = ({ label, on, pop = 0 }) => (
  <div style={{ fontFamily: FONT.sans, fontWeight: 700, fontSize: 28, padding: '12px 17px', clipPath: notch(4), color: on ? C.text : C.soft, background: on ? C.accent : 'transparent', boxShadow: on ? 'none' : `inset 0 0 0 3px ${C.line}`, scale: `${1 + pop * 0.18}` }}>{label}</div>
);

export const Pick: React.FC<{ s: Strings }> = ({ s }) => {
  const frame = useCurrentFrame();
  const channels = [...s.channels, 'schedule', 'game-night'];
  const pop = (at: number) => (frame >= at ? 1 - ramp(frame, at, 8) : 0);
  const [cx, cy] = path(frame, [
    [0, 1500, 1080],
    [18, L + 44, ROW0 + 12],
    [TICK_AT[1] - 4, L + 44, ROW0 + ROW_H + 12],
    [TICK_AT[2] - 4, L + 44, ROW0 + ROW_H * 2 + 12],
    [TICK_AT[3] - 4, L + 44, ROW0 + ROW_H * 3 + 12],
    [HTML_AT - 4, 1474, 326],
    [LAUNCH_AT - 6, 1560, 846],
    [170, 1640, 900],
  ]);
  const press = [...TICK_AT, HTML_AT, LAUNCH_AT].some((a) => frame >= a && frame < a + 4);
  const launched = frame >= LAUNCH_AT;
  const flash = launched ? 1 - ramp(frame, LAUNCH_AT, 14) : 0;

  return (
    <AbsoluteFill>
      <Scrim />
      <FeaturePanel f={s.formats} at={6} />
      <Card style={{ left: L, top: T, width: 940, height: 820 }}>
        <div style={{ height: 96, display: 'flex', alignItems: 'center', gap: 18, padding: '0 30px', borderBottom: `4px solid ${C.line}`, background: C.night }}>
          <Owl cell={3.4} />
          <span style={{ fontFamily: FONT.sans, fontWeight: 800, fontSize: 38, color: C.text }}>Vespry</span>
          <span style={{ fontFamily: FONT.sans, fontWeight: 600, fontSize: 30, color: C.muted, marginLeft: 10 }}>{s.server}</span>
        </div>
        <div style={{ position: 'absolute', top: 96, left: 0, width: 430, bottom: 0, borderRight: `4px solid ${C.line}`, background: C.bg }}>
          <div style={{ fontFamily: FONT.sans, fontWeight: 700, fontSize: 24, letterSpacing: 2, color: C.muted, padding: '26px 30px 10px', textTransform: 'uppercase' }}>{s.ui.channelsHead}</div>
          {channels.map((c, i) => {
            const at = TICK_AT[i as 0 | 1 | 2 | 3];
            const on = at !== undefined && frame >= at;
            return (
              <div key={c} style={{ height: ROW_H, display: 'flex', alignItems: 'center', gap: 20, padding: '0 30px', background: on ? 'rgba(108,92,224,.16)' : 'transparent' }}>
                <Box on={on} pop={at === undefined ? 0 : pop(at)} />
                <span style={{ fontFamily: FONT.sans, fontWeight: 600, fontSize: 36, color: on ? C.text : C.soft }}>
                  <span style={{ color: C.muted, marginRight: 8 }}>#</span>
                  {c}
                </span>
              </div>
            );
          })}
        </div>
        <div style={{ position: 'absolute', top: 96, left: 460, right: 30, bottom: 0, paddingTop: 30, display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ fontFamily: FONT.sans, fontWeight: 700, fontSize: 24, letterSpacing: 2, color: C.muted, textTransform: 'uppercase' }}>{s.ui.format}</div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            <Chip label="JSON" on={false} />
            <Chip label="HTML" on={frame >= HTML_AT} pop={pop(HTML_AT)} />
            <Chip label="CSV" on={false} />
            <Chip label="TXT" on={false} />
          </div>
          <div style={{ fontFamily: FONT.sans, fontWeight: 700, fontSize: 24, letterSpacing: 2, color: C.muted, textTransform: 'uppercase', marginTop: 22 }}>{s.ui.media}</div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            {s.ui.mediaKinds.map((k) => (
              <Chip key={k} label={k} on />
            ))}
          </div>
        </div>
        <div style={{ position: 'absolute', left: 460, right: 30, bottom: 50, height: 92, clipPath: notch(6), background: launched ? '#7d6ef0' : C.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 18, fontFamily: FONT.sans, fontWeight: 800, fontSize: 38, color: C.text, scale: frame >= LAUNCH_AT && frame < LAUNCH_AT + 4 ? '0.96' : '1', boxShadow: `0 0 0 ${Math.round(flash * 14)}px rgba(240,181,74,${flash * 0.6})` }}>
          <svg width={26} height={30} viewBox="0 0 6 7" shapeRendering="crispEdges"><path d="M0 0h2v1h2v1h2v3H4v1H2v1H0z" fill={C.text} /></svg>
          {s.ui.launch}
        </div>
      </Card>
      <Cursor x={cx} y={cy} press={press} />
    </AbsoluteFill>
  );
};
