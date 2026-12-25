Vespry enregistre tes conversations Discord dans un fichier .zip sur ton ordinateur : serveurs, salons, fils, forums, messages privés et groupes, avec leurs images, vidéos, messages vocaux et fichiers.

La demande de données officielle de Discord ne contient que les messages que tu as écrits. Vespry garde toute la conversation, réponses comprises.

**Comment ça marche**

1. Ouvre discord.com dans {{browser}} et connecte-toi comme d'habitude.
2. Clique sur le bouton Vespry, en haut à droite de Discord. Un panneau s'ouvre par-dessus la page.
3. Coche les salons ou les conversations à garder, et relis-les avant si tu veux.
4. Choisis tes formats et lance. Le .zip arrive dans tes téléchargements.

Tu n'as ni compte à créer, ni jeton à copier. Une courte visite te montre tout la première fois.

**Ce que tu obtiens**

- Des pages HTML présentées comme la discussion d'origine, qui s'ouvrent hors ligne dans n'importe quel navigateur, images comprises
- Du JSON au format documenté, pour les scripts et les outils d'IA
- Du CSV pour un tableur et du TXT pour une lecture simple
- Des classeurs Excel, le PDF en un clic depuis la page HTML, l'export des médias seuls, et tous les emojis et stickers d'un serveur
- Plusieurs formats en un seul export, avec les médias rangés dans des dossiers

**Pensé pour les longs exports**

- Chaque paquet de messages est écrit sur le disque dès qu'il arrive. Si un onglet se ferme ou si le navigateur plante, l'export repart du dernier paquet.
- Un nouvel export du même serveur ne prend que ce qui a été publié depuis le précédent.
- Une sauvegarde par jour ou par semaine se lance seule tant qu'un onglet Discord est ouvert.
- Les très gros salons se découpent en fichiers de 5 000, 10 000 ou 25 000 messages.

**Garde ce qui compte**

- Filtre par date, auteur, mot-clé, mention, messages épinglés, images, vidéos, stickers ou liens
- Combine les filtres avec ET, OU et SAUF
- Coche des messages un par un dans l'aperçu
- Mets un mot de passe AES-256 sur le .zip

**Supprime tes messages en masse**

- Supprime, réécris ou retire tes réactions sur un serveur, des salons choisis ou tes messages privés
- Filtre par date, mot, pièce jointe ou lien ; les épinglés sont gardés par défaut
- Rien ne change avant que tu aies vu un aperçu (20 messages au plus) et le total, puis tapé le mot de confirmation
- Une copie .zip d'abord, si tu veux : s'il manque un message ou une pièce jointe, rien n'est supprimé. Emojis, autocollants et vignettes peuvent manquer
- Lent exprès. Supprimer en série est ce que Discord surveille le plus

**Pourquoi Vespry demande ces autorisations**

{{permissions}}

**Ce que deviennent tes données**

Tes messages vont dans le fichier que tu télécharges, et nulle part ailleurs. Aucun serveur Vespry ne les reçoit. Ta session Discord reste dans ton navigateur. Il n'y a ni publicité, ni mesure d'audience, ni pistage.

À l'ouverture du panneau, Vespry charge la liste publique des soutiens et les crédits. Ces requêtes ne contiennent rien sur toi ni sur ton compte Discord. Si tu veux vérifier, le code est public et la politique de confidentialité liste chaque connexion de l'extension.

**À lire avant d'exporter**

Les conditions de Discord interdisent d'automatiser un compte utilisateur. Depuis mars 2026, des personnes signalent des sanctions après avoir utilisé un outil d'export, de la déconnexion forcée au compte suspendu. Par défaut, Vespry va lentement : un salon à la fois, entre 1,5 et 3,5 secondes entre deux lectures, et une pause d'environ dix minutes toutes les 40 à 50 minutes. Il s'arrête au premier refus et te dit pourquoi.

Le risque baisse, il ne disparaît pas, et aucun outil ne peut promettre le contraire. Vespry te demande ton accord avant ton premier export. Si tu ne peux prendre aucun risque, sers-toi de la demande officielle : Paramètres, Données et confidentialité, Demande de données.

**Questions**

*Combien de temps ça prend ?* Environ quatre minutes pour 10 000 messages, plus les images et les vidéos. C'est lent exprès.

*Peut-il retrouver des messages supprimés ?* Non. Il enregistre ce qui est sur Discord quand tu le lances.

*Enregistre-t-il les rôles et les permissions ?* Non. Il enregistre les messages et les fichiers, pas la structure du serveur.

*Peut-il créer un PDF ?* Oui. Ouvre la page HTML et appuie sur « Imprimer ou enregistrer en PDF » en haut.

*C'est gratuit ?* Oui, en entier et sans limite de messages. Tu peux laisser un don s'il t'a servi. Ça ne débloque rien.

**Qui le fabrique**

Vespry est écrit par Samuel Muselet, développeur indépendant en France, et édité par son entreprise, L'Atelier de Sam. Le code est libre, sous licence MIT. Si quelque chose ne marche pas, écris-moi sur GitHub, je lis tout.

- Site et guides : https://vespry.atelier-sam.fr/fr/
- Ce qu'on sait des bannissements : https://vespry.atelier-sam.fr/fr/guides/risque-bannissement-export-discord/
- Politique de confidentialité : https://vespry.atelier-sam.fr/fr/confidentialite/
- Code source : https://github.com/atelier-sam/vespry
- Signaler un problème : https://github.com/atelier-sam/vespry/issues

L'interface existe en 15 langues : anglais, français, allemand, espagnol, italien, portugais, néerlandais, polonais, finnois, turc, russe, japonais, coréen, chinois et hindi.

Vespry est indépendant. Il n'a aucun lien avec Discord Inc. et n'est pas approuvé par lui.
