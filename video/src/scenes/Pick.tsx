import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { FeaturePanel, Scrim } from '../ui';
import { Dissolve, Pointer, Screen, camera, mid, rectOf } from '../Screen';
import { PICK as T } from '../timing';
import type { Lang, Strings } from '../strings';

/** On coche quatre salons, on ajoute deux formats, on lance : la vraie fenêtre, en gros plan. */
export const Pick: React.FC<{ s: Strings; lang: Lang }> = ({ s, lang }) => {
  const frame = useCurrentFrame();
  const p = (n: string) => mid(rectOf(lang, n));
  const ticks = T.ticks.map((_, i) => p(`tick${i}`));
  const formats = T.formats.map((_, i) => p(`fmt${i}`));
  const launch = p('launch');
  const cam = camera([
    { f: 0, x: 470, y: 392, z: 1.16 },
    { f: 18, x: 470, y: 392, z: 1.16 },
    { f: 48, x: 262, y: 366, z: 2.05 },
    { f: 86, x: 262, y: 374, z: 2.05 },
    { f: 112, x: 950, y: 410, z: 2.0 },
    { f: 134, x: 950, y: 420, z: 2.0 },
    { f: 158, x: 940, y: 610, z: 2.0 },
    { f: 176, x: 940, y: 610, z: 2.0 },
    { f: 212, x: 326, y: 620, z: 1.72 },
    { f: 240, x: 326, y: 624, z: 1.76 },
  ], frame);
  const states = [
    [0, 'pick-0'],
    ...T.ticks.map((f, i) => [f, `pick-${i + 1}`] as const),
    ...T.formats.map((f, i) => [f, `pick-${i + 5}`] as const),
    [T.launch - 8, 'pick-7'],
    [T.launch + 3, 'pick-8'],
  ] as const;
  return (
    <AbsoluteFill>
      <Scrim />
      <Dissolve side="left" from={760} to={880}>
        <Screen lang={lang} cam={cam} states={states} />
      </Dissolve>
      <FeaturePanel f={s.formats} at={6} />
      <Pointer
        cam={cam}
        clicks={[...T.ticks, ...T.formats, T.launch]}
        pts={[
          [16, 640, 660],
          ...ticks.map(([x, y], i) => [T.ticks[i]! - 3, x, y] as const),
          [T.ticks[3] + 4, ...ticks[3]!],
          ...formats.map(([x, y], i) => [T.formats[i]! - 3, x, y] as const),
          [T.formats[1] + 5, ...formats[1]!],
          [T.launch - 5, ...launch],
          [T.launch + 10, ...launch],
          [T.launch + 40, launch[0] - 120, launch[1] + 160],
        ]}
      />
    </AbsoluteFill>
  );
};
