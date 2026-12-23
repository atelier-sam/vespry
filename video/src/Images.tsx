import React from 'react';
import { AbsoluteFill } from 'remotion';
import { Owl } from './Owl';
import { Screen, camera } from './Screen';
import { Sky } from './Sky';
import { C, FONT, notch } from './theme';
import type { Lang } from './strings';

/** Miniature YouTube (rendue à 1280×720) : lisible à la taille d'un timbre, donc peu de mots. */
const WORDS: Record<Lang, { l1: string; l2: string; tag: string }> = {
  en: { l1: 'Save your', l2: 'Discord history', tag: 'Free · Open source' },
  fr: { l1: 'Garde ton', l2: 'historique Discord', tag: 'Gratuit · Libre' },
};
export const Thumbnail: React.FC<{ lang: Lang }> = ({ lang }) => {
  const t = WORDS[lang];
  return (
    <AbsoluteFill style={{ background: C.night }}>
      <Sky shootingAt={9999} />
      <Screen lang={lang} cam={camera([{ f: 0, x: 0, y: 0, z: 1.35, sx: 1210, sy: 150 }], 0)} states={[[0, 'pick-4']]} />
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(24,20,32,.92) 0%, rgba(24,20,32,.8) 50%, rgba(24,20,32,0) 66%)' }} />
      <div style={{ position: 'absolute', left: 90, top: 90 }}><Owl cell={20} /></div>
      <div style={{ position: 'absolute', left: 90, top: 420, fontFamily: FONT.pixel, fontSize: lang === 'fr' ? 170 : 200, lineHeight: 0.88, color: C.text, textShadow: `0 10px 0 ${C.night}`, whiteSpace: 'nowrap' }}>{t.l1}<br /><span style={{ color: C.beak }}>{t.l2}</span></div>
      <div style={{ position: 'absolute', left: 90, top: 840, fontFamily: FONT.pixel, fontSize: 90, lineHeight: 1, color: C.ink, background: C.green, padding: '16px 32px 10px', clipPath: notch(8) }}>{t.tag}</div>
    </AbsoluteFill>
  );
};

/** Bannière de la chaîne (rendue à 2560×1440) : tout tient dans la zone centrale que YouTube garde partout. */
export const Banner: React.FC = () => (
  <AbsoluteFill style={{ background: C.night }}>
    <Sky shootingAt={9999} />
    <div style={{ position: 'absolute', left: 380, width: 1160, top: 382, height: 316, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 56 }}>
      <Owl cell={15} />
      <div>
        <div style={{ fontFamily: FONT.pixel, fontSize: 170, lineHeight: 0.85, color: C.text, textShadow: `0 8px 0 ${C.night}` }}>Vespry</div>
        <div style={{ fontFamily: FONT.serif, fontStyle: 'italic', fontSize: 50, marginTop: 14, color: C.text, textShadow: `0 3px 0 ${C.night}`, whiteSpace: 'nowrap' }}>Your Discord history, saved on your computer.</div>
      </div>
    </div>
  </AbsoluteFill>
);
