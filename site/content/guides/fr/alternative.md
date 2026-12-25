---
id: alternative
slug: alternative-discordchatexporter
group: 1
nav: Comparer les outils
navline: Vespry et ses concurrents
title: Une alternative à DiscordChatExporter, sans jeton à copier
desc: Vespry, DiscordChatExporter, Discrub et les extensions payantes comparés en décembre 2026, avec ce que chacun fait mieux et les limites des versions gratuites.
seo: Alternatives à DiscordChatExporter comparées
updated: 2026-12-24
published: 2026-12-15
next: [ban, export-channel, resume]
---
DiscordChatExporter est un bon logiciel et il reste la référence. On cherche autre chose pour deux raisons : il faut y copier le jeton de son compte, et un export arrêté repart de zéro. Vespry est une extension : il travaille dans l'onglet où tu es déjà connecté, et il reprend.

Je fabrique Vespry. J'ai vérifié cette comparaison le 15 décembre 2026, et les lignes sur les messages et les réactions le 24 décembre 2026, dans la documentation et le code de chaque projet.

| | Vespry | DiscordChatExporter | Discrub |
|---|---|---|---|
| Ce que c'est | Extension | Logiciel, ligne de commande | Extension, application web |
| Jeton à copier | Non | Oui | Non |
| Reprend après un plantage | Oui | Non | Oui |
| Nouveaux messages seuls | Automatique | À la main, par date | À la main, par date |
| Sauvegardes planifiées | Incluses | Avec cron ou le Planificateur | Non |
| Formats | HTML, PDF, Excel, JSON, CSV, TXT | HTML, JSON, CSV, TXT | HTML, JSON, CSV, TXT |
| .zip chiffré | Oui | Non | Non |
| Aperçu avant l'export | Oui | Non | Oui |
| Supprime et modifie tes messages en masse | Oui, par date, mot, pièce jointe ou lien | Non | Oui |
| Retire tes réactions en masse | Oui | Non | Oui |
| Licence | MIT | MIT | Code visible, tous droits réservés |
| Prix | Gratuit | Gratuit | Gratuit, options décoratives |

## Quand choisir DiscordChatExporter

Si tu veux une ligne de commande, un serveur sans navigateur ou un compte de bot. Exporter avec un bot accepté par le serveur est la seule méthode que les règles de Discord permettent, et DiscordChatExporter le fait bien. Vespry ne le fait pas.

## Quand choisir Discrub

Si tu veux partir du paquet de données que Discord t'envoie : Discrub l'ouvre, pas Vespry. Les deux font le ménage dans tes messages et tes réactions. Vespry peut d'abord enregistrer une copie .zip des salons, et ne supprime rien s'il y manque un message ou une pièce jointe.

## Les extensions payantes

Deux extensions bien placées dans la boutique Chrome se disent gratuites et s'arrêtent vite :

- **DiscordSuite** exporte 300 messages gratuits, en tout et pour toujours. Ensuite, c'est 4,99 $ par mois ou 24,99 $ par an. Elle crée des PDF directement, là où Vespry passe par la fenêtre d'impression du navigateur.
- **DiscordKit** exporte 200 messages gratuits par tâche. Ensuite, c'est 8,99 $ par mois ou 47,99 $ par an.

Vespry n'a ni limite ni version payante. [Les dons](@support) le financent.

## Le même risque pour tous

Tout outil de cette page qui passe par ton propre compte va contre les conditions de Discord. [Ce qu'on sait des bannissements](@ban) vaut aussi pour Vespry.
