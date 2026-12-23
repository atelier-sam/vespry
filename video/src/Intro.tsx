import React from 'react';
import { AbsoluteFill, Audio, staticFile } from 'remotion';
import { TransitionSeries, linearTiming } from '@remotion/transitions';
import { loadFont } from '@remotion/fonts';
import { Sky } from './Sky';
import { pixelWipe } from './ui';
import { STRINGS, type Lang } from './strings';
import { SCENES, WIPE } from './timing';
import { Opening } from './scenes/Opening';
import { History } from './scenes/History';
import { Pick } from './scenes/Pick';
import { Crash } from './scenes/Crash';
import { Package } from './scenes/Package';
import { Backup } from './scenes/Backup';
import { Ending } from './scenes/Ending';

loadFont({ family: 'Jersey 10', url: staticFile('fonts/jersey-10-latin.woff2') });
loadFont({ family: 'Mona Sans', url: staticFile('fonts/mona-sans-latin.woff2'), weight: '200 900' });
loadFont({ family: 'Instrument Serif', url: staticFile('fonts/instrument-serif-latin.woff2') });
loadFont({ family: 'Instrument Serif', url: staticFile('fonts/instrument-serif-italic-latin.woff2'), style: 'italic' });
loadFont({ family: 'Departure Mono', url: staticFile('fonts/departure-mono.woff2') });

export type IntroProps = { lang: Lang; sound: boolean };

export const Intro: React.FC<IntroProps> = ({ lang, sound }) => {
  const s = STRINGS[lang];
  const wipe = <TransitionSeries.Transition presentation={pixelWipe()} timing={linearTiming({ durationInFrames: WIPE })} />;
  return (
    <AbsoluteFill style={{ background: '#181420' }}>
      {/* Un seul ciel pour toute la vidéo : la nuit continue d'une scène à l'autre. */}
      <Sky shootingAt={40} />
      <TransitionSeries>
        <TransitionSeries.Sequence name="Ouverture" durationInFrames={SCENES.opening}>
          <Opening s={s} />
        </TransitionSeries.Sequence>
        {wipe}
        <TransitionSeries.Sequence name="Tout le salon" durationInFrames={SCENES.history}>
          <History s={s} lang={lang} />
        </TransitionSeries.Sequence>
        {wipe}
        <TransitionSeries.Sequence name="Choisir et lancer" durationInFrames={SCENES.pick}>
          <Pick s={s} lang={lang} />
        </TransitionSeries.Sequence>
        {wipe}
        <TransitionSeries.Sequence name="Plantage et reprise" durationInFrames={SCENES.crash}>
          <Crash s={s} lang={lang} />
        </TransitionSeries.Sequence>
        {wipe}
        <TransitionSeries.Sequence name="Le .zip" durationInFrames={SCENES.package}>
          <Package s={s} lang={lang} />
        </TransitionSeries.Sequence>
        {wipe}
        <TransitionSeries.Sequence name="Sauvegardes" durationInFrames={SCENES.backup}>
          <Backup s={s} lang={lang} />
        </TransitionSeries.Sequence>
        {wipe}
        <TransitionSeries.Sequence name="Fin" durationInFrames={SCENES.ending}>
          <Ending s={s} />
        </TransitionSeries.Sequence>
      </TransitionSeries>
      {sound ? <Audio src={staticFile('audio/bande-son.wav')} /> : null}
    </AbsoluteFill>
  );
};
