---
id: ban
slug: risque-bannissement-export-discord
group: 1
nav: Le risque de bannissement
navline: Ce qu’on sait, ce qu’on ignore
title: Peut-on être banni pour avoir exporté Discord ?
desc: Oui, ça peut arriver. Ce que disent les règles de Discord, ce que des utilisateurs signalent depuis mars 2026, ce que personne ne sait, et comment réduire le risque.
seo: DiscordChatExporter est-il sûr ? Le risque de ban
updated: 2026-12-21
published: 2026-12-15
next: [export-channel, alternative, export-dms]
---
Oui, ça peut arriver. La plupart des exports se passent bien, mais les règles de Discord sont de son côté et des personnes ont signalé des sanctions. Si perdre ton compte serait grave, sers-toi de la demande de données officielle et de rien d'autre.

Je fabrique un outil d'export, alors lis cette page en le sachant. Chaque fait renvoie à sa source.

## Ce que dit Discord

[Les conditions de Discord](https://discord.com/terms) interdisent d'extraire les données du service en masse, et automatiser un compte utilisateur est contraire à ses règles. Elles ne citent pas les outils d'export. Elles ne font pas non plus d'exception pour tes propres conversations.

## Ce que des utilisateurs signalent

Depuis le 1er mars 2026, [une longue discussion chez DiscordChatExporter](https://github.com/Tyrrrz/DiscordChatExporter/issues/1497) rassemble des témoignages : déconnexions forcées, mots de passe à changer, restrictions temporaires et, dans certains cas, comptes suspendus. [Discrub a une discussion semblable](https://github.com/pratherbytecraft/discrub/issues/14). Le premier témoignage vient de quelqu'un qui utilisait l'outil depuis des années sans souci.

## DiscordChatExporter et Discrub sont-ils sûrs ?

Comme programmes, oui, pour autant qu'on puisse le vérifier : leur code est public et beaucoup de gens s'en servent. Le risque vient d'ailleurs. Ils lisent Discord avec ton compte, ce que les règles interdisent, et des sanctions ont été signalées pour les deux. C'est pareil pour Vespry et pour tous les outils qui marchent ainsi.

Un cas est à part : un bot invité par les responsables du serveur, utilisé avec DiscordChatExporter. Discord autorise un bot à lire les salons qu'il voit. Ça ne marche pas pour tes messages privés.

## Ce que personne ne sait

Discord n'a pas expliqué ce qui déclenche une sanction. Personne à l'extérieur ne peut te donner un pourcentage, et un outil qui se dit « sûr » ou « indétectable » devine.

Un signal probable : une requête qui ne ressemble pas au client Discord, envoyée par un autre programme, sans ses en-têtes ni ses cookies, vite et en parallèle. C'est une déduction à partir des témoignages, Discord ne l'a pas dit.

## Ce qui réduit le risque

- **Exporte moins.** Prends les salons et les dates qu'il te faut.
- **Va lentement.** Un salon à la fois, avec des pauses.
- **Arrête-toi quand Discord refuse.** Si tu es déconnecté ou si on te demande une vérification, laisse ton compte tranquille quelques jours.
- **Ne colle pas ton jeton dans un programme ou sur un site.** Celui qui l'a a ton compte.
- **N'utilise pas un second compte** pour contourner une sanction.

## Ce que fait Vespry

Vespry envoie ses requêtes depuis ton onglet Discord ouvert, avec les en-têtes du client. Par défaut, il attend entre 1,5 et 3,5 secondes entre deux lectures, traite un salon à la fois et fait une pause d'environ dix minutes toutes les 40 à 50 minutes. Au premier refus ou à la première page de vérification, il s'arrête et te le dit.

Le risque baisse, il ne disparaît pas. Vespry te demande de l'accepter avant ton premier export.

## La solution sans risque

Dans Discord, ouvre **Paramètres**, puis **Données et confidentialité**, puis **Demander mes données**. Discord t'envoie un fichier avec les messages que tu as écrits. Les réponses des autres n'y sont pas, et les pièces jointes sont des liens. Si ça te suffit, prends-la.
