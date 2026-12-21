/**
 * Nouveautés montrées aux utilisateurs (/changelog/, /fr/nouveautes/) : ce qui change pour eux, pas la liste
 * technique du dépôt (CHANGELOG.md). La plus récente d'abord. Une version s'ajoute ici AVANT sa mise en ligne :
 * build.mjs refuse de construire si la version de stores.json n'y est pas.
 */
export const RELEASES = [
  {
    v: '1.2.3', date: '2026-12-18',
    en: { h: 'Available on the Chrome Web Store', items: ['Vespry can now be installed from the Chrome Web Store, in Chrome, Brave, Vivaldi, Opera and Arc.', 'The export script is a third lighter: code meant for very old browsers is gone.', 'A GitHub Sponsors link sits next to the donation button.'] },
    fr: { h: 'Disponible sur le Chrome Web Store', items: ['Vespry s’installe maintenant depuis le Chrome Web Store, dans Chrome, Brave, Vivaldi, Opera et Arc.', 'Le script d’export est plus léger d’un tiers : le code prévu pour de très vieux navigateurs est parti.', 'Un lien GitHub Sponsors est placé à côté du bouton de don.'] },
  },
  {
    v: '1.2.2', date: '2026-12-16',
    en: { h: 'Leave a review, if you like', items: ['After an export, one quiet line offers to leave a review. It goes away for good after a click or “Later”.'] },
    fr: { h: 'Un avis, si tu veux', items: ['Après un export, une ligne discrète propose de laisser un avis. Elle disparaît pour de bon après un clic ou « Plus tard ».'] },
  },
  {
    v: '1.2.0', date: '2026-12-15',
    en: { h: 'Everything a message contains', items: ['Forwarded messages keep their text and files, in all four formats.', 'App messages in Discord’s new layout are saved with their text and media.', 'Voice messages show their waveform and length above the player.', 'A message that started a thread links to that thread’s file.', 'The HTML page has day separators and reads well on a phone.'] },
    fr: { h: 'Tout ce qu’un message contient', items: ['Les messages transférés gardent leur texte et leurs fichiers, dans les quatre formats.', 'Les messages d’applications au nouveau format de Discord sont enregistrés avec leur texte et leurs médias.', 'Les messages vocaux montrent leur onde et leur durée au-dessus du lecteur.', 'Un message qui a lancé un fil renvoie vers le fichier de ce fil.', 'La page HTML sépare les jours et se lit bien sur un téléphone.'] },
  },
  {
    v: '1.1.0', date: '2026-11-09',
    en: { h: 'Slower on purpose', items: ['Requests leave from your open Discord tab, one channel at a time, with irregular pauses.', 'At the first refusal from Discord, Vespry stops and tells you why.', 'Vespry explains the risk for your account before the first export.'] },
    fr: { h: 'Lent, et c’est voulu', items: ['Les requêtes partent de ton onglet Discord ouvert, un salon à la fois, avec des pauses irrégulières.', 'Au premier refus de Discord, Vespry s’arrête et te dit pourquoi.', 'Vespry explique le risque pour ton compte avant le premier export.'] },
  },
];
