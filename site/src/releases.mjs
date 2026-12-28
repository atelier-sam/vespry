/**
 * Nouveautés montrées aux utilisateurs (/changelog/, /fr/nouveautes/) : ce qui change pour eux, pas la liste
 * technique du dépôt (CHANGELOG.md). La plus récente d'abord. Une version s'ajoute ici AVANT sa mise en ligne :
 * build.mjs refuse de construire si la version de stores.json n'y est pas.
 */
export const RELEASES = [
  {
    v: '1.6.3', date: '2026-12-28',
    en: { h: 'Accents, spreadsheets and link previews', items: ['File names keep accents and other alphabets.', 'In CSV files, a message starting like a formula stays plain text in Excel and LibreOffice.', 'Images from link previews are now saved in the archive.', 'The guided tour no longer opens on the Discord sign-in screen.'] },
    fr: { h: 'Accents, tableurs et aperçus de liens', items: ['Les noms de fichiers gardent les accents et les autres alphabets.', 'Dans les CSV, un message qui ressemble à une formule reste du texte dans Excel et LibreOffice.', 'Les images des aperçus de liens sont maintenant enregistrées dans l’archive.', 'La visite guidée ne s’ouvre plus sur l’écran de connexion de Discord.'] },
  },
  {
    v: '1.6.2', date: '2026-12-28',
    en: { h: 'Report a problem on Discord', items: ['“Report a problem” now offers Discord as well as GitHub: the report, with names masked, is copied and you paste it in the problems forum.', 'A link to the Vespry Discord server is in the extension.', 'After uninstalling, a page asks one optional question. There are still no usage statistics.'] },
    fr: { h: 'Signaler un problème sur Discord', items: ['« Signaler un problème » propose Discord en plus de GitHub : le rapport, noms masqués, est copié et tu le colles dans le forum des problèmes.', 'L’extension contient un lien vers le Discord de Vespry.', 'Après une désinstallation, une page pose une seule question facultative. Toujours aucune statistique d’usage.'] },
  },
  {
    v: '1.6.1', date: '2026-12-25',
    en: { h: 'Shorter store summary', items: ['Same features as 1.6.0. Only the one-line description shown in the browser stores and in your extension list changes back.'] },
    fr: { h: 'Résumé de boutique raccourci', items: ['Mêmes fonctions que la 1.6.0. Seule la ligne de description affichée dans les boutiques et la liste des extensions revient à l’ancienne.'] },
  },
  {
    v: '1.6.0', date: '2026-12-25',
    en: { h: 'Excel, PDF, media only, server emojis', items: ['Export to Excel (.xlsx): real dates, a frozen header row and filters.', 'Each exported HTML page has a “Print or save as PDF” button.', '“Media only” saves the pictures, videos, voice messages and files, without the message files.', 'You can add all of a server’s emojis and stickers to the .zip.'] },
    fr: { h: 'Excel, PDF, médias seuls, emojis du serveur', items: ['Export Excel (.xlsx) : de vraies dates, l’en-tête figé et des filtres.', 'Chaque page HTML exportée a un bouton « Imprimer ou enregistrer en PDF ».', '« Médias seuls » enregistre les images, vidéos, messages vocaux et fichiers, sans les fichiers de messages.', 'Tu peux ajouter au .zip tous les emojis et stickers d’un serveur.'] },
  },
  {
    v: '1.5.0', date: '2026-12-25',
    en: { h: 'Clean up your own messages', items: ['A new Cleanup tab deletes or rewrites your messages, or removes your reactions, across a server, chosen channels or your conversations. Filter by date, word, attachment or link.', 'You see the list first, and nothing changes until you type the confirmation word. Pause and resume whenever you like.', 'Vespry can save a .zip copy first; the cleanup only starts once that file is saved.', 'Fixed: “Delete selection” could remove other people’s messages if your account had the right to, pinned ones included. It now only ever deletes yours.', 'Deleting in bulk is what Discord watches most closely: it lowers no risk to do it with a tool.'] },
    fr: { h: 'Fais le ménage dans tes messages', items: ['Un nouvel onglet Ménage supprime ou réécrit tes messages, ou retire tes réactions, sur un serveur, des salons choisis ou tes conversations. Filtres par date, mot, pièce jointe ou lien.', 'Tu vois d’abord la liste, et rien ne change avant que tu tapes le mot de confirmation. Pause et reprise quand tu veux.', 'Vespry peut enregistrer d’abord une copie .zip ; le ménage ne démarre qu’une fois ce fichier enregistré.', 'Corrigé : « Supprimer la sélection » pouvait effacer les messages d’autres personnes si ton compte en avait le droit, épinglés compris. Seuls les tiens partent désormais.', 'La suppression en série est ce que Discord surveille le plus : le faire avec un outil ne retire pas ce risque.'] },
  },
  {
    v: '1.4.0', date: '2026-12-23',
    en: { h: 'Automatic backup repeats your export', items: ['Tick your channels, choose “Repeat automatically”, daily or weekly. Vespry keeps the same channels, filters and formats. Until now it took the whole server.', 'Each .zip saves itself in your downloads, with its date and only the new messages. Nothing new, no file.', 'If a channel is deleted, Vespry tells you and carries on with the others. If the server is gone, the backup stops.', 'Weekly backups no longer slip when the browser restarts, and an unfinished export no longer leaves a gap in the next one.', 'Notifications now follow the language of your browser.'] },
    fr: { h: 'La sauvegarde automatique refait ton export', items: ['Coche tes salons, choisis « Refaire automatiquement », par jour ou par semaine. Vespry garde les mêmes salons, filtres et formats. Jusqu’ici, il prenait tout le serveur.', 'Chaque .zip s’enregistre seul dans tes téléchargements, avec sa date et seulement les nouveaux messages. Rien de neuf, pas de fichier.', 'Si un salon est supprimé, Vespry te le dit et continue avec les autres. Si c’est le serveur, la sauvegarde s’arrête.', 'Une sauvegarde hebdomadaire ne se décale plus au redémarrage du navigateur, et un export inachevé ne laisse plus de trou dans le suivant.', 'Les notifications suivent la langue de ton navigateur.'] },
  },
  {
    v: '1.3.1', date: '2026-12-21',
    en: { h: 'Vespry now works on Firefox', items: ['On Firefox, Vespry never found the open Discord session, so no export could start. It does now.', 'Chrome was not affected.'] },
    fr: { h: 'Firefox fonctionne', items: ['Sur Firefox, Vespry ne trouvait jamais la session Discord ouverte : aucun export ne pouvait partir. C’est réparé.', 'Chrome n’était pas touché.'] },
  },
  {
    v: '1.3.0', date: '2026-12-21',
    en: { h: 'Easier to read, faster, and a real .zip', items: ['The export downloads as a .zip. Some browsers saved it as .txt.', 'Avatars and emoji are downloaded once instead of at every message, so channels with pictures finish much sooner.', 'Text is larger, and you can resize the window. It remembers its size.', 'Automatic backup has its own page and uses your local time.', 'The queue shows the time left and why it is waiting.'] },
    fr: { h: 'Plus lisible, plus rapide, un vrai .zip', items: ['L’export se télécharge en .zip. Certains navigateurs l’enregistraient en .txt.', 'Les avatars et les emojis ne sont plus téléchargés à chaque message, mais une seule fois : un salon avec des images se termine bien plus vite.', 'Les textes sont plus gros et la fenêtre se redimensionne. Elle garde sa taille.', 'La sauvegarde automatique a sa page, à l’heure de ton ordinateur.', 'La file montre le temps restant et pourquoi elle attend.'] },
  },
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
