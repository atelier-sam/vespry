---
id: resume
slug: reprendre-export-discord
group: 0
nav: Reprendre un export
navline: Après un plantage
title: Reprendre un export Discord qui a planté
desc: Un long export Discord s’est arrêté en route. Comment Vespry repart du dernier paquet enregistré, et comment préparer un très gros export.
seo: Reprendre un export Discord qui a planté
updated: 2026-12-15
published: 2026-12-15
next: [backup, alternative, export-channel]
---
Un gros salon met des heures à s'exporter. Pendant ce temps, le portable se met en veille, le navigateur se met à jour ou le Wi-Fi coupe. Avec beaucoup d'outils, l'export est perdu et on repart du premier message.

## Ce que fait Vespry

Vespry écrit chaque paquet de messages dans le stockage du navigateur dès qu'il arrive. Le `.zip` est fabriqué à la fin, à partir de ce qui est sur le disque. Quand quelque chose arrête l'export, les paquets déjà lus restent là.

- **Tu as fermé l'onglet Discord.** L'export se met en pause. Il repart quand Discord est de nouveau ouvert.
- **Le navigateur a planté ou l'ordinateur a redémarré.** Rouvre le navigateur, rouvre Discord, et l'export repart du dernier paquet enregistré.
- **Discord a refusé une requête.** Vespry arrête tout et t'explique pourquoi. Il ne repart pas seul : c'est toi qui décides, avec le bouton **Reprendre**.

Ce dernier cas est différent exprès. Insister après un refus est un bon moyen d'attirer l'attention sur ton compte. [En savoir plus sur les bannissements](@ban).

## Préparer un très gros export

- Exporte quelques salons à la fois. Tu auras des fichiers utilisables plus tôt.
- Découpe les gros salons au-delà de 25 000 messages : le réglage est dans le panneau. Une seule page HTML de 200 000 messages est lente à ouvrir dans n'importe quel navigateur.
- Laisse les vidéos si tu n'en as pas besoin. Elles prennent le plus de temps et de place.
- Vérifie la place libre sur ton disque. Les médias sont stockés une fois dans le navigateur et une fois dans le `.zip`, jusqu'à ce que tu supprimes l'export de l'historique.
- Ne désinstalle pas Vespry et n'efface pas les données du navigateur pendant un export. Les paquets enregistrés partiraient avec.

## Avec DiscordChatExporter

Il n'a pas de reprise. On s'en sort en découpant le travail soi-même : un lancement par salon, ou un par période avec `--after` et `--before`. Si l'un échoue, on ne refait que celui-là. Il a aussi une option de découpage pour les gros salons.
