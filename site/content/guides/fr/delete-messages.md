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
3. Choisis un serveur, ou l'enveloppe pour tes messages privés, et coche les salons. Cocher tout le serveur inclut ses fils ; un salon coché seul ne les inclut pas.
4. Règle les filtres si tu veux en garder une partie : période, mot, messages avec pièce jointe ou avec lien. Les messages épinglés sont gardés par défaut.
5. Clique sur **Chercher mes messages**. Rien n'est encore modifié.
6. Vérifie les filtres rappelés, l'aperçu (20 messages au plus, les plus récents et les plus anciens) et le total, clique sur **Supprimer** et tape le mot de confirmation.

## Garder une copie

La case « D'abord me faire une copie » est cochée par défaut. Vespry exporte dans un .zip les salons où il a trouvé des messages, et ne supprime rien tant que ce fichier n'est pas enregistré, ou s'il y manque un message ou une pièce jointe. Garde l'onglet **Ménage** ouvert pendant la copie : si tu le fermes, la suppression ne part pas.

La copie ne garantit pas les emojis, les autocollants ni les vignettes des liens. Elle n'est pas proposée pour les réactions. Ce qui est supprimé sur Discord ne revient pas.

## Réécrire ou retirer des réactions

Le même onglet remplace le texte de tes messages par un autre (Discord les marque alors « modifié »), ou retire les réactions que tu as mises. Retirer des réactions est beaucoup plus long, car il faut lire tous les messages du salon. Les super-réactions restent.

## C'est lent, exprès

Au rythme par défaut, Vespry supprime un message toutes les 3 à 6 secondes et fait des pauses. Mille messages demandent une à deux heures. Un onglet Discord doit rester ouvert. Sur Firefox, garde aussi le panneau Vespry ouvert, même pendant une longue pause. Si le navigateur se ferme, tu reprends là où c'était arrêté.

Un message que Discord refuse de supprimer est compté, et les autres continuent. Tout s'arrête si Discord bloque le compte.

## Le risque

Supprimer en série depuis un compte d'utilisateur va contre les conditions de Discord, et c'est ce que Discord surveille le plus. Aller lentement réduit le risque sans le supprimer. [Ce qu'on sait des bannissements](@ban).

La recherche s'appuie sur l'index de Discord. Elle peut manquer des messages, surtout dans un salon très récent ou illisible. Vespry le signale quand Discord le lui dit, ce qui n'est pas toujours le cas. Si c'est important, relance une recherche à la fin.
