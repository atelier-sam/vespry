---
id: firefox
slug: exporter-discord-firefox
group: 1
nav: Avec Firefox
navline: Installation et premier export
title: Exporter Discord avec Firefox
seo: Exporter Discord avec Firefox, extension gratuite
desc: Exporte tes salons, serveurs et messages privés Discord depuis Firefox avec une extension gratuite de la boutique Mozilla. Ce qu’elle fait et comment l’installer.
updated: 2026-12-21
published: 2026-12-21
next: [export-channel, ban, alternative]
---
La plupart des outils d'export Discord sont faits pour Chrome. Vespry est dans [la boutique de Mozilla](https://addons.mozilla.org/firefox/addon/vespry-discord-export/) avec les mêmes fonctions que sur Chrome, gratuit et sans limite de messages.

## L'installer

1. Ouvre [Vespry sur Firefox Add-ons](https://addons.mozilla.org/firefox/addon/vespry-discord-export/) et clique sur **Ajouter à Firefox**. Il faut Firefox 142 ou plus récent.
2. Ouvre `discord.com` dans Firefox et connecte-toi. Si Discord était déjà ouvert, recharge l'onglet.
3. Le bouton **Vespry** apparaît en haut à droite de Discord.

Ensuite, [exporter un salon](@export-channel) se passe comme dans les autres navigateurs.

## Ce qu'il enregistre

Des serveurs entiers, des salons, des fils, des forums, des messages privés et des groupes, avec leurs images, leurs vidéos, leurs messages vocaux et leurs fichiers. Tu choisis entre HTML, Excel, JSON, CSV et TXT, ou tu en prends plusieurs à la fois.

Si Firefox se ferme ou se met à jour en plein export, Vespry [repart du dernier paquet enregistré](@resume).

## Ce que dit la boutique de Mozilla

La page liste les autorisations que Vespry demande et les données qu'il traite. Il lui faut l'accès à Discord, puisque c'est ce qu'il exporte. Tes messages vont dans le fichier que tu télécharges et aucun serveur Vespry ne les reçoit. Le [code source](https://github.com/atelier-sam/vespry) est public, et Mozilla le reçoit à chaque version.

## Avant ton premier export

Le navigateur ne change pas les règles : les conditions de Discord interdisent d'automatiser un compte, dans Firefox comme dans Chrome. Lis d'abord [ce qu'on sait des bannissements](@ban).
