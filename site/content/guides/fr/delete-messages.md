---
id: delete-messages
slug: supprimer-messages-discord
group: 0
nav: Supprimer tes messages
navline: En masse, par date ou mot
title: Comment supprimer ses messages Discord en masse
desc: Supprime, réécris ou retire les réactions de TES messages Discord, sur un serveur ou en privé, filtrés par date, mot, pièce jointe ou lien, avec une copie avant.
seo: Supprimer ses messages Discord en masse
updated: 2026-12-24
published: 2026-12-24
next: [ban, export-dms, export-channel]
---
Discord supprime un message à la fois. Vespry peut le faire sur tout un serveur, quelques salons ou tes messages privés, et seulement sur tes propres messages.

## Supprimer tes messages

1. [Installe Vespry](@install), ouvre `discord.com` dans le navigateur et connecte-toi.
2. Clique sur le bouton **Vespry**, puis sur l'onglet **Ménage**.
3. Choisis un serveur, ou l'enveloppe pour tes messages privés, et coche les salons. Cocher tout le serveur inclut ses fils.
4. Règle les filtres si tu veux en garder une partie : période, mot, messages avec pièce jointe ou avec lien. Les messages épinglés sont gardés, sauf si tu demandes le contraire.
5. Clique sur **Chercher mes messages**. Rien n'est encore modifié.
6. Vérifie l'aperçu et le total, clique sur **Supprimer** et tape le mot de confirmation.

## Garder une copie

La case « D'abord me faire une copie » est cochée par défaut. Vespry exporte les salons choisis dans un .zip avant de supprimer quoi que ce soit, et s'arrête là si la copie est incomplète. Ce qui est supprimé sur Discord ne revient pas.

## Réécrire ou retirer des réactions

Le même onglet remplace le texte de tes messages par un autre (Discord les marque alors « modifié »), ou retire les réactions que tu as mises. Retirer des réactions est beaucoup plus long, car il faut lire tous les messages du salon.

## C'est lent, exprès

Au rythme par défaut, Vespry supprime un message toutes les 3 à 6 secondes et fait des pauses. Mille messages demandent une à deux heures. Un onglet Discord doit rester ouvert ; si le navigateur se ferme, tu reprends là où c'était arrêté.

## Le risque

Supprimer en série depuis un compte d'utilisateur va contre les conditions de Discord, et c'est ce que Discord surveille le plus. Aller lentement réduit le risque sans le supprimer. [Ce qu'on sait des bannissements](@ban).

La recherche s'appuie sur l'index de Discord. Elle peut manquer des messages dans un salon très récent ou illisible, et Vespry le signale dans ce cas. Si c'est important, relance une recherche à la fin.
