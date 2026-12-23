import React from 'react';
import { Composition, Still } from 'remotion';
import { Intro, type IntroProps } from './Intro';
import { Banner, Thumbnail } from './Images';
import { DURATION } from './timing';

export const Root: React.FC = () => (
  <>
    <Composition id="Intro-en" component={Intro} durationInFrames={DURATION} fps={30} width={1920} height={1080} defaultProps={{ lang: 'en', sound: true } satisfies IntroProps} />
    <Composition id="Intro-fr" component={Intro} durationInFrames={DURATION} fps={30} width={1920} height={1080} defaultProps={{ lang: 'fr', sound: true } satisfies IntroProps} />
    <Still id="Miniature-en" component={Thumbnail} width={1920} height={1080} defaultProps={{ lang: 'en' as const }} />
    <Still id="Miniature-fr" component={Thumbnail} width={1920} height={1080} defaultProps={{ lang: 'fr' as const }} />
    <Still id="Banniere" component={Banner} width={1920} height={1080} />
  </>
);
