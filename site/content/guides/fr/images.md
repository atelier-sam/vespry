---
id: images
slug: telecharger-images-salon-discord
group: 0
nav: Télécharger les images
navline: Toutes les photos d’un salon
title: Télécharger toutes les images d’un salon Discord
seo: Télécharger toutes les images d’un salon Discord
desc: Enregistre d’un coup toutes les images d’un salon, d’un serveur ou d’un message privé Discord, à leur taille d’origine, rangées par dossier. Gratuit et sans limite.
updated: 2026-12-21
published: 2026-12-21
next: [export-channel, backup, ban]
---
Discord fait enregistrer les images une par une. Pour les prendre toutes, il faut un outil qui lit le salon en entier. Vespry le fait pour un salon, un serveur complet ou un message privé, et range les fichiers dans un seul `.zip`.

Lis d'abord [ce qu'on sait des bannissements](@ban). Les conditions de Discord interdisent d'automatiser un compte, et ça vaut aussi pour un outil qui ne prend que les images.

## Ne prendre que les images

1. [Installe Vespry](@install), ouvre `discord.com` dans ce navigateur et connecte-toi.
2. Clique sur le bouton **Vespry**, en haut à droite de Discord, puis coche les salons voulus.
3. Dans **Médias à télécharger**, garde **Images** et retire les vidéos, l'audio et les fichiers.
4. Passe les réglages en **Avancé**. Dans les filtres, active **Image** pour laisser de côté les messages qui n'en contiennent pas.
5. Lance l'export.

## Où les trouver

Dans le `.zip`, ouvre le dossier `media`. Il contient un sous-dossier par salon, avec les images à la taille que Discord conserve. Les avatars et les emojis personnalisés sont à part, dans `avatars` et `emojis`.

L'export contient aussi les messages : tu sais qui a posté chaque image, et quand. La page HTML les montre à leur place dans la conversation.

## Vidéos, vocaux et fichiers

Le même réglage les prend. Active **Vidéos**, **Audio** ou **Fichiers** et retire le reste. Les vidéos pèsent le plus lourd : vérifie ta place sur le disque avant.

## Pourquoi le faire maintenant

Les liens des pièces jointes Discord expirent au bout d'environ un jour. Une liste de liens copiée aujourd'hui ne s'ouvrira plus la semaine prochaine. Les images rangées dans l'archive, si.

Si un message a été supprimé avant l'export, son image est perdue avec lui.
