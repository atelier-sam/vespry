---
id: pdf
slug: exporter-discord-en-pdf
group: 0
nav: Enregistrer en PDF
navline: Pour imprimer ou envoyer
title: Enregistrer une conversation Discord en PDF
seo: Exporter une conversation Discord en PDF, gratuitement
desc: Transforme un salon ou un message privé Discord en PDF, gratuitement. Exporte-le en HTML avec Vespry, puis imprime la page en PDF depuis ton navigateur.
updated: 2026-12-21
published: 2026-12-21
next: [export-channel, export-dms, ban]
---
Vespry n'a pas de bouton PDF. Il écrit une page HTML qui ressemble à la conversation, et tous les navigateurs savent transformer cette page en PDF. C'est une étape de plus, et c'est gratuit.

## De Discord au PDF

1. [Installe Vespry](@install), ouvre `discord.com` dans ce navigateur et connecte-toi.
2. Clique sur le bouton **Vespry** et coche le salon ou le message privé.
3. Règle les deux dates si une partie te suffit. Une conversation courte donne un PDF lisible.
4. Garde le format **HTML** et lance l'export.
5. Décompresse l'archive en entier, sinon les images manqueront dans la page.
6. Ouvre la page du dossier `html`, puis fais **Ctrl+P** (**Cmd+P** sur Mac) et choisis **Enregistrer au format PDF**.

Dans la fenêtre d'impression, active les **graphiques d'arrière-plan** pour garder les couleurs. Laisse-les de côté pour économiser l'encre.

## Les longues conversations

Un navigateur peine à imprimer des dizaines de milliers de messages d'un coup. Exporte un mois à la fois avec les dates, ou sers-toi de **Découper les gros salons** dans les réglages avancés pour avoir plusieurs pages plus courtes.

## Comme preuve

Un PDF s'envoie facilement, et se modifie tout aussi facilement. Si la conversation doit prouver quelque chose, garde aussi le `.zip` intact, note la date de l'export et demande à la personne concernée ce qu'elle accepte. Le fichier JSON garde l'identifiant et l'heure exacte de chaque message.

## Ce qui ne tient pas dans un PDF

Les vidéos et les messages vocaux ne se lisent pas sur du papier. Ils restent dans le `.zip`, à côté de la page.
