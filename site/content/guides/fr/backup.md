---
id: backup
slug: sauvegarder-serveur-discord
group: 0
nav: Sauvegarder un serveur
navline: Les messages, pas les rôles
title: Sauvegarder les messages d’un serveur Discord
desc: Enregistre les messages et les fichiers d’un serveur Discord, puis mets la sauvegarde à jour chaque jour ou chaque semaine. Ce qu’elle contient et ce qu’elle laisse.
seo: Sauvegarder les messages d’un serveur Discord
updated: 2026-12-23
published: 2026-12-15
next: [resume, export-channel, ban]
---
« Sauvegarde Discord » veut dire trois choses différentes. Vérifie que tu es sur la bonne page.

- **Les messages et les fichiers d'un serveur.** C'est ici.
- **La structure d'un serveur**, avec ses salons, ses rôles et ses permissions. Vespry ne l'enregistre pas. Un modèle de serveur ou un bot de sauvegarde le fait.
- **Les codes de secours** pour retrouver ton compte. Ils sont dans les paramètres de Discord, à l'authentification à deux facteurs.

## Enregistrer les messages la première fois

1. [Installe Vespry](@install) et ouvre ton serveur dans le navigateur.
2. Clique sur le bouton **Vespry** et choisis le serveur.
3. Coche les salons qui comptent. La case du haut les coche tous, et sur un gros serveur ça peut durer des heures.
4. Choisis HTML pour relire la sauvegarde, et JSON si tu penses la traiter un jour.
5. Lance l'export. Les forums et les fils sont compris.

Tu ne peux enregistrer que les salons que ton compte peut lire.

## La garder à jour

La sauvegarde automatique est un export que Vespry refait tout seul.

1. Coche tes salons et règle l'export comme d'habitude.
2. Juste au-dessus du bouton Lancer, choisis « Refaire automatiquement », par jour ou par semaine, et l'heure.
3. Clique sur **Lancer et programmer**. Le premier export part tout de suite.

Ensuite, Vespry garde les mêmes salons et les mêmes réglages, ne prend que les nouveaux messages et enregistre le .zip dans tes téléchargements. S'il n'y a rien de neuf, il ne crée pas de fichier. L'onglet « Sauvegarde automatique » montre la prochaine échéance, et tu peux y changer l'heure ou tout arrêter. Une seule sauvegarde tourne à la fois, pour un serveur.

Il faut un onglet Discord ouvert dans ce navigateur. S'il n'y en a pas à l'heure prévue, la sauvegarde attend que tu rouvres Discord. Si ton ordinateur est éteint la nuit, choisis une heure où tu es devant.

Si un salon choisi est supprimé, Vespry te le dit et continue avec les autres. Si c'est le serveur, la sauvegarde s'arrête. Les .zip déjà enregistrés restent sur ton ordinateur.

Vespry ne garde pas ton mot de passe : les .zip automatiques ne sont pas chiffrés.

## Avant la fermeture d'un serveur

Quand un serveur est supprimé, ses messages partent avec lui. Si tu apprends qu'un serveur va fermer, commence par les salons auxquels tu tiens le plus. Vespry lit lentement exprès : pour un gros serveur, prévois une journée, pas une heure.

## Ce qu'on ne peut pas en faire

Tu ne peux pas importer cette sauvegarde dans un autre serveur ni dans une autre messagerie. C'est une archive pour lire, chercher et traiter.

## Demande avant

Si ce serveur n'est pas le tien, demande à ceux qui le gèrent. Enregistrer les messages de centaines de personnes n'est pas anodin, et le RGPD peut s'appliquer à ce que tu en fais.
