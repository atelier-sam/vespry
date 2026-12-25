---
id: export-channel
slug: exporter-conversation-discord
group: 0
nav: Exporter un salon
navline: Tout l’historique, pas à pas
title: Comment exporter une conversation Discord
desc: Enregistre un salon Discord avec ses réponses, ses images et ses messages vocaux dans un fichier sur ton ordinateur, en HTML, PDF, Excel, JSON, CSV ou TXT.
seo: Exporter une conversation Discord, pas à pas
updated: 2026-12-15
published: 2026-12-15
next: [export-dms, ban, resume]
---
Discord n'a pas de bouton pour enregistrer un salon. Sa demande de données officielle ne renvoie que les messages que tu as écrits, avec les pièces jointes sous forme de liens. Pour garder toute une conversation, il faut un autre outil. Voici comment faire avec Vespry, une extension de navigateur gratuite.

Lis d'abord [ce qu'on sait des bannissements](@ban). Les conditions de Discord interdisent d'automatiser un compte, et aucun outil d'export n'est sans risque.

## Exporter un salon avec Vespry

1. [Installe Vespry](@install) et ouvre `discord.com` dans ce navigateur. Connecte-toi comme d'habitude. L'application de bureau ne convient pas : une extension n'y a pas accès.
2. Clique sur le bouton **Vespry**, en haut à droite de Discord.
3. Choisis le serveur à gauche, puis coche un ou plusieurs salons. Clique sur le nom d'un salon pour le relire avant l'export.
4. À droite, choisis les formats et les médias à prendre. Laisse les dates vides pour avoir tout l'historique.
5. Lance l'export. Le `.zip` arrive dans tes téléchargements quand c'est fini.

Tu peux fermer le panneau pendant ce temps, tant que l'onglet Discord reste ouvert. Si tu fermes l'onglet, l'export attend et repart quand tu rouvres Discord.

## Quel format choisir

| Tu veux | Prends |
|---|---|
| Relire plus tard, avec les images | HTML |
| Chercher dedans, garder du texte simple | TXT |
| Trier et compter dans un tableur | Excel / CSV |
| Nourrir un script ou un outil d'IA | JSON |

Tu peux en cocher plusieurs et tout avoir en un seul export. Pour un PDF, ouvre la page HTML et appuie sur « Imprimer ou enregistrer en PDF » en haut. Si tu ne veux que les images et les fichiers, choisis « Médias seuls ».

## Combien de temps ça prend

Vespry lit 100 messages à la fois et attend entre 1,5 et 3,5 secondes entre deux lectures. C'est voulu. Compte environ quatre minutes pour 10 000 messages, et environ une heure pour 100 000 avec la pause qu'il fait en route. Les images et les vidéos s'ajoutent.

## Ce qu'il y a dans le .zip

Un fichier par salon pour chaque format, les médias rangés dans des dossiers, et un `INDEX.md` qui liste le tout. Les images sont dans l'archive : elles s'ouvrent encore quand les liens de Discord ont expiré. Le [format des fichiers est documenté](https://github.com/atelier-sam/vespry/blob/main/docs/SCHEMA.md), en anglais.

## Ce qu'il ne sait pas faire

Il enregistre ce qui est sur Discord au moment où tu le lances. Un message supprimé avant l'export est perdu, et Vespry ne peut pas le retrouver.
