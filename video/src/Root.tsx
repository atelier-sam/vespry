import React from 'react';
import { Composition } from 'remotion';
import { Intro, type IntroProps } from './Intro';
import { DURATION } from './timing';

export const Root: React.FC = () => (
  <>
    <Composition id="Intro-en" component={Intro} durationInFrames={DURATION} fps={30} width={1920} height={1080} defaultProps={{ lang: 'en', sound: true } satisfies IntroProps} />
    <Composition id="Intro-fr" component={Intro} durationInFrames={DURATION} fps={30} width={1920} height={1080} defaultProps={{ lang: 'fr', sound: true } satisfies IntroProps} />
  </>
);
