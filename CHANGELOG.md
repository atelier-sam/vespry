# Changelog — Vespry

Versionnage sémantique (semver). La version affichée dans le header de
l'overlay et le popup vient de `package.json`.

## [1.6.3] — 2026-12-28 — l'export relu sur le vrai Discord

### Corrigé
- Les noms de fichiers gardent les accents et les autres écritures : le salon « général » ne
  devient plus `g_n_ral`, un salon en japonais n'est plus une suite de `_`.
- CSV : un message commençant par `=`, `+`, `-` ou `@` n'est plus lu comme une formule par
  Excel ou LibreOffice.
- Les images d'aperçu de liens sont enregistrées dans l'archive (elles restaient des liens).
- La visite guidée ne s'ouvre plus sur l'écran de connexion de Discord.

## [1.6.2] — 2026-12-28 — signaler par Discord

### Ajouté
- « Signaler un problème » propose Discord ou GitHub. Pour Discord, le rapport (noms masqués) est
  copié, raccourci pour tenir dans un message, puis un lien ouvre le serveur : plus besoin de compte GitHub.
- Lien vers le Discord de Vespry dans l'extension (bandeau de l'export et fenêtre de l'icône).
- À la désinstallation, une page pose une seule question facultative. Aucune statistique d'usage.

## [1.6.1] — 2026-12-25 — résumé de la fiche

### Corrigé
- Le Chrome Web Store a refusé la 1.6.0 pour « trop de mots clés » dans le résumé, à cause
  de la liste de formats allongée : les résumés de la 1.5.0, acceptés, sont revenus. Aucune
  fonction ne change.

## [1.6.0] — 2026-12-25 — Excel, PDF, médias seuls, collection du serveur

### Ajouté
- **Excel (.xlsx)** : les colonnes du CSV, avec de vraies dates, l'en-tête figé et les filtres.
- **PDF** : un bouton « Imprimer ou enregistrer en PDF » en haut de chaque page HTML exportée.
- **Médias seuls** : les fichiers postés, sans fichiers de messages, avatars ni emojis.
- **Emojis et stickers du serveur** : toute la collection, à cocher (les stickers animés
  vectoriels sont enregistrés en `.json`).

## [1.5.0] — 2026-12-25 — faire le ménage dans TES messages

### Ajouté
- **Onglet « Ménage »** : supprimer, réécrire tes messages, ou retirer tes réactions, sur un
  serveur entier, des salons choisis ou des conversations privées. Filtres par date, mot,
  pièce jointe, lien ; les épinglés sont gardés par défaut.
- La liste trouvée est montrée avant tout geste ; rien ne change sans le mot tapé. Pause,
  reprise et recherche abandonnable.
- **Copie d'abord** : les salons concernés sont exportés en .zip, et le ménage ne démarre
  qu'une fois ce fichier enregistré en entier.

### Corrigé
- **« Supprimer la sélection »**, dans l'aperçu, pouvait effacer les messages d'une autre
  personne quand le compte en avait le droit (modération), épinglés compris. Seuls tes
  messages sont désormais retenus ; les autres et les épinglés sont annoncés comme écartés.
  Cette suppression passe par le même moteur que le ménage.

### Tests
- Le ménage et la suppression d'une sélection, dans de vrais Chromium et Firefox.

## [1.4.0] — 2026-12-23 — la sauvegarde automatique reprend ton export

### Ajouté
- **« Refaire automatiquement »** au-dessus du bouton Lancer : l'export choisi devient la
  sauvegarde, avec les mêmes salons, filtres, médias et formats. Avant, elle prenait tous
  les salons du serveur, en HTML, quoi qu'on ait choisi.
- Le .zip d'une sauvegarde s'enregistre seul, avec sa date. Rien de neuf : pas de fichier.
- Un salon supprimé est signalé et les autres continuent. Un serveur supprimé arrête la
  sauvegarde. Déconnexion et refus de Discord sont dits, puis réessayés à l'échéance suivante.

### Corrigé
- Une sauvegarde hebdomadaire pouvait être repoussée à chaque redémarrage du navigateur.
- La suite reprenait à la date du dernier export, même inachevé ou filtré : des messages
  pouvaient manquer. Elle se calcule maintenant salon par salon.
- Les notifications étaient en français dans toutes les langues.

### Tests
- Le premier export, la suite, un salon puis un serveur supprimés, dans de vrais Chromium
  et Firefox.

## [1.3.1] — 2026-12-21 — Firefox

### Corrigé
- **Sur Firefox, Vespry ne détectait jamais la session Discord**, dans toutes les
  versions publiées : le script qui la lit importait un fichier que Firefox cherchait
  sur discord.com. Il est maintenant autonome. Chrome n'était pas touché.

### Tests
- Banc dans un vrai Firefox (`scripts/e2e-firefox/run.sh`) : export, reprise, refus de
  Discord, fenêtre, sauvegarde automatique.

## [1.3.0] — 2026-12-21 — plus lisible, plus rapide, un vrai .zip

### Corrigé
- **L'export se téléchargeait en `.txt`** : le fichier était un zip valide, mais sans
  type déclaré, et le navigateur en devinait un. Il porte maintenant `application/zip`.
- **Un petit salon prenait très longtemps** : les avatars et les emojis étaient
  retéléchargés à chaque message. Chaque fichier n'est plus pris qu'une fois, six à la
  fois au plus. Le rythme des requêtes vers Discord n'a pas changé.
- Une vidéo lente n'est jamais coupée tant qu'elle avance ; un transfert muet depuis
  trente secondes est abandonné, puis retenté à la reprise.
- Supprimer un export pendant son démarrage ne le fait plus réapparaître.
- Une panne passagère de Discord met l'export en pause au lieu de le laisser bloqué.
- Les bulles d'aide étaient transparentes et coupées.

### Interface
- Textes plus gros partout. La fenêtre se redimensionne par ses bords et ses coins et
  garde la taille choisie.
- **Sauvegarde automatique** a sa page, à l'heure de l'ordinateur (c'était en UTC).
- Plus de mode Simple / Avancé : l'essentiel est visible, le reste se déplie.
- La file dit le temps restant et pourquoi elle attend.

### Tests
- Banc dans un vrai Chromium (`npm run test:e2e:local`) : il ouvre les fichiers
  réellement téléchargés, coupe et reprend un export, joue les refus de Discord. Aucun
  paquet n'est produit s'il échoue.

## [1.2.3] — 2026-12-18 — plus de polyfill pour vieux navigateurs

- Le paquet n'embarque plus core-js, que la bibliothèque de zip tirait avec elle
  (polyfills pour Internet Explorer). Le Chrome Web Store l'avait pris pour du code
  obscurci et refusé la 1.2.1 ; chaque appel passe maintenant par la fonction native
  du navigateur. Le script principal d'export pèse 370 Ko au lieu de 540.
- Lien GitHub Sponsors à côté du don par Stripe, dans le pied de l'overlay.

## [1.2.2] — 2026-12-16 — un avis, si on veut

- Après un export terminé, une ligne discrète sous « Export terminé » propose de
  laisser un avis sur la boutique (Chrome, Firefox). Trois fois au plus, plus
  jamais après un clic ou « Plus tard ».
- Images des fiches de boutique refaites depuis la nouvelle interface.

## [1.2.1] — 2026-12-16 — code lisible

- Le paquet n'est plus minifié : le Chrome Web Store avait refusé la 1.1.1 en
  prenant du code minifié (un polyfill d'une dépendance) pour du code obscurci.
  Aucun changement de fonctionnement.

## [1.2.0] — 2026-12-15 — tout ce qu'un message contient

### Export
- **Messages transférés** : leur texte et leurs fichiers manquaient à l'export
  (Discord les range dans `message_snapshots`). Ils sont maintenant téléchargés
  et affichés dans les quatre formats.
- **Messages d'applications au nouveau format** (composants V2 : textes,
  galeries, fichiers, sections) : texte et médias gardés.
- **Audio dans les aperçus de liens** (ajouté par Discord à l'automne) :
  téléchargé, avec un lecteur dans le HTML.
- **Messages vocaux** : forme d'onde et durée dans le HTML, au-dessus du lecteur.
- **Fils** : le message d'origine indique le fil, avec un lien vers son fichier
  quand il fait partie de l'export.
- **TXT et CSV** : chemins de tous les fichiers (stickers et images d'aperçus
  compris), lien d'origine quand un fichier n'a pas été téléchargé, noms des
  personnes mentionnées au lieu de « @membre ».
- Réponse à un message sans texte : le nom du fichier cité remplace le vide.
- HTML : séparateurs de jour, taille des fichiers, lisible sur téléphone.

### Panneau
- Emojis personnalisés en images dans l'aperçu, transferts et fils visibles,
  citations sans leurs marques de mise en forme.

### Suivi de Discord
- **Veille quotidienne** : la description publique de l'API et le client web de
  Discord sont comparés chaque jour à ce que Vespry sait traiter ; un écart
  ouvre un ticket GitHub (`docs/maintaining.md`, « Discord watch »).
- Les champs inconnus signalés par les utilisateurs (option désactivée par
  défaut) n'arrivaient nulle part : le service n'avait pas de clé GitHub. La
  veille les lit maintenant elle-même, sans clé.

### Dons
- Le paiement se fait dans la page de soutien du site, sans redirection.

## [1.1.1] — 2026-12-15 — fiche des stores

### Stores
- Nom « Vespry — Discord Export & Backup », et nom + résumé **traduits dans les
  15 langues** (`public/_locales/`) : les stores affichent et indexent la fiche
  dans la langue du visiteur. Les noms tiennent dans 45 caractères (limite
  d'Edge), les résumés dans 132 (limite de Chrome).

### Signaler un problème
- Le bouton ouvre le **formulaire de bug** du dépôt (étiquette `bug` posée
  d'office), champ « Vespry report » et version préremplis. Rapport en
  anglais, la langue des tickets publics ; le journal de la tâche reste dans
  la langue de l'interface.
- **Longueur bornée** : au-delà de 5 000 caractères d'URL (GitHub répond 500
  vers 7 300, 414 au-delà de 9 000, mesuré le 09/11/2026), les lignes les
  plus anciennes du journal puis des erreurs sont retirées, avec une ligne
  qui le dit. Le rapport complet, masqué de la même façon, est copié dans le
  presse-papier avant l'ouverture de l'onglet.
- Ne lève plus jamais : une moitié de paire UTF-16 dans le journal faisait
  lever `encodeURIComponent` pendant la gestion d'une erreur.
- **Masquage renforcé** (revue du 09/11/2026) : un nom de salon qui contient
  lui-même « — », « · » ou « … » laissait sa fin en clair ; un serveur nommé
  `https` désarmait le masquage des liens ; une parenthèse dans un lien en
  laissait la fin (nom de fichier, paramètres) en clair. Les noms exacts des
  salons de la tâche sont désormais masqués en entier.
- **Masquage par intervalles** (seconde revue du 09/11/2026) : tous les
  détecteurs cherchent sur le texte d'origine et ce qui se chevauche est
  masqué d'un bloc. Un nom de serveur contenant une adresse ou un lien laissait
  son début en clair ; un salon connu plus court que le vrai nom en laissait la
  fin ; une ligne terminée par un retour chariot (texte CRLF) échappait au
  masquage des salons. Sont aussi masqués : un salon dont le nom commence par
  `#` ou un blanc, le nom d'un emoji de serveur dans une erreur de réaction,
  les liens Discord ou `www.` sans schéma, les e-mails non ASCII. Une très
  longue ligne ne bloque plus le rapport (temps linéaire).

### Dons
- Pot **atelier** (« Soutien à L'Atelier de Sam ») pour les dons lancés depuis
  code.atelier-sam.fr, avec son propre mur ; le donateur revient sur l'établi.
- `POST /checkout` accepte une page de retour (`returnUrl`), limitée à
  l'origine exacte d'un projet inscrit : un don à Vespry lancé depuis le site
  y revient au lieu de finir sur les pages du service.
- Les noms et mots des donateurs perdent leurs caractères invisibles
  (largeur nulle, inversion de sens d'écriture, remplissages vides) avant
  d'entrer sur le mur ; une insulte coupée par un invisible ne passe plus le
  filtre. Les emoji composés restent entiers.

### Dépôt
- Formulaire de bug, `CONTRIBUTING.md`, modèle de pull request,
  `docs/maintaining.md` ; modèle d'idées des Discussions en anglais.

## [1.1.0] — 2026-11-09 — export discret

Depuis mars 2026, Discord sanctionne des comptes qui exportent leur
historique par jeton utilisateur (déconnexion, restriction, suspension en
récidive). Vespry émettait ses requêtes depuis l'extension, sans cookies ni
en-têtes du client, 2 à 3 salons en parallèle et 0,7 s fixe entre deux
lots : une signature facile à repérer. Ce chantier la retire.

### Mode discret
- **Requêtes émises depuis l'onglet discord.com**, par le module REST du
  client Discord (repli : `fetch` même-origine avec les en-têtes que le
  client a lui-même envoyés, jamais d'en-tête inventé). Plus aucune requête
  vers l'API Discord ne part de l'extension. Liste blanche des routes
  appliquée des deux côtés du relais.
- **Rythme à deux crans**, appliqué à tout (export, comptage, aperçu,
  suppression) : *Discret* par défaut (un salon à la fois, 1,5 à 3,5 s
  aléatoires, pause de 8 à 12 min toutes les 40 à 50 min, plafond par
  session) et *Normal* (deux fois plus rapide) derrière un avertissement.
- **Arrêt net** au premier signal de Discord (401/403, captcha, page de
  protection, 429 répétés ou `retry_after` > 60 s) : l'export se met en
  pause et l'écran dit pourquoi, dans la langue de l'utilisateur. Plus de
  relance en rafale. Onglet Discord fermé : pause, puis reprise automatique
  à la réouverture.
- **Exports planifiés** : partent seulement si un onglet Discord est ouvert,
  sinon attendent la prochaine ouverture.
- **Moins de requêtes** : comptage préalable en série, mis en cache 30 min et
  réutilisé au lancement (avant : refait deux fois, en parallèle).

### Sûreté (relecture croisée Codex)
- **Un refus arrête tout** : dès que Discord refuse (session, captcha,
  protection, débit), plus aucune requête ne part, pour aucune tâche
  (exports en file, suppression parallèle, estimation, fils), y compris
  celles déjà en attente. Un bandeau dit pourquoi ; lancer et supprimer sont
  grisés jusqu'au clic sur « Reprendre ».
- **Une tâche ne change jamais de compte** : chaque requête est liée au
  compte du début ; un onglet Discord connecté à un autre compte est ignoré,
  et sans onglet du bon compte la tâche s'arrête. Le compte se vérifie au
  moment même de l'envoi, sur l'en-tête qui part ; un jeton illisible
  n'émet rien.
- **Jamais deux fois la même requête** : ni repli `fetch` après un appel du
  client resté sans réponse lisible, ni nouvel essai sur un autre onglet
  quand la liaison casse après l'envoi.
- `retry_after` de Discord respecté par toute la file, immédiatement (les
  requêtes déjà en attente ne passent plus devant).
- Liste blanche des routes durcie : un chemin que l'analyseur d'URL
  réécrirait (`\`, `%2e`, `%2f`, `%5c`) est refusé. Avant, le segment
  emoji d'une réaction permettait d'atteindre une autre route.
- Canal privé entre la page et l'extension : la première poignée de main
  gagne, et aucun script de la page ne reçoit le port, même s'il remplace
  les primitives du navigateur après le chargement. Un `ready` en retard
  n'est plus perdu (le canal restait coupé jusqu'au rechargement).
- Un refus de Discord pendant le chargement de la session pose aussi le
  verrou : l'écran le dit, et seul « Reprendre » relance.
- Arrêt « Discord pas encore chargé » : la reprise automatique arrive
  vraiment (l'onglet se ré-annonce), et le bouton « Reprendre » reste là.
- Export planifié en attente : tiré une seule fois même si deux onglets
  Discord s'ouvrent ensemble.

### Avertissement honnête
- La modale du premier export disait « rarement sanctionné », faux depuis
  mars 2026. Réécrite : les sanctions observées, ce que fait Vespry pour les
  limiter, aucune garantie. Traduite dans les 15 langues (elle était en
  français seul).
- La suppression en série rappelle le risque à chaque fois et porte le
  réglage de rythme.
- Les textes qui disaient « tu peux fermer l'onglet Discord, l'export
  continue » sont corrigés (README, tutoriel, modale gros export).

### Dons
- Un seul canal, Stripe : le panneau Soutiens montre un bouton « Soutenir
  Vespry » qui ouvre la même modale de paiement que le mur. Avant, deux
  boutons « Dons bientôt disponibles » désactivés.
- Retrait du lien GitHub Sponsors, qui menait à un profil jamais activé
  (`credits.json`, README, bouton Sponsor du dépôt `.github/FUNDING.yml`).
  Ko-fi et Sponsors restent dormants côté service de dons.
- Page de dons publique `/donate` (15 langues), pour le README et le
  bouton Sponsor de GitHub, qui mène au même mur.
- Service de dons : un mur par projet soutenu (liste fermée des projets,
  libellé de paiement et paliers propres à chacun). Rien ne change pour
  l'extension, qui reste sur le mur de Vespry.

### Interne
- Test de parité des 15 langues (mêmes clés, mêmes variables).
- Dépendances de développement à jour : vitest 4, vite 6.4.5, web-ext 10.8,
  @crxjs 2.7, playwright 1.65 ; service de dons : wrangler 4.158, vitest 4,
  workers-types 5. `npm audit` passe de 26 failles (5 critiques) à 3
  « faibles » sans correctif publié (deepmerge, via l'outil de lint Firefox,
  jamais embarqué) ; service de dons : 13 → 0.
- `scripts/build-artifacts.sh` bâtit les zips des stores depuis le COMMIT
  exact (`git archive` + `npm ci` + portes + `SHA256SUMS`), plus depuis
  l'arbre de travail ; il remplace GitHub Actions sur le chemin de release.
- zip.js reste figé en 2.8.26 : les versions récentes chargent leurs codecs
  par `import()` dynamique, ce que les stores refusent (code non embarqué).

## [1.0.0] — 2026-06-07

Première version publique, soumise au Chrome Web Store, à Microsoft Edge
Add-ons et à Mozilla AMO.

### Session 2026-05-21 (suite) — tuto fix critique + reset Vespry

**Bug critique tuto résolu** : le tuto était rendu dans le shadow DOM
Vespry, dont un parent a `filter: blur(55px)` qui casse `position: fixed`
(crée un containing block). Conséquence : backdrop transparent, spotlight
mal positionné, impossible de cibler le bouton lanceur Discord. Fix :
Tutorial.tsx réécrit pour vivre dans **son propre host DOM** attaché à
`document.body`, avec son CSS embarqué (`Tutorial.css?inline`). Le tuto
peut maintenant cibler à la fois le DOM principal Discord (`scope: 'doc'`)
et le shadow Vespry (`scope: 'shadow'`).

**Step 0 ajouté** : pointe le bouton lanceur Vespry (`#vespry-launch-btn`)
au tout début du tuto. Texte : « Voici Vespry. Clique sur ce bouton à tout
moment pour exporter une conversation Discord. » Quand l'utilisateur clique
sur le bouton, l'overlay s'ouvre et le tuto avance automatiquement au
step 1 (détection du `.v-rail` dans le shadow root).

**Onboarding au premier launch sur Discord** : flag
`vespry.firstSeenOnDiscord` introduit. Au montage du content-script, si
absent, le tuto démarre automatiquement au step 0 (200 ms après le rAF
pour laisser le bouton lanceur se rendre).

**Bouton « Revoir le tuto » réparé** : le popup reset les flags, le
content-script écoute `chrome.storage.onChanged` et déclenche le tuto
immédiatement (step 0 si Vespry pas ouvert, step 1 sinon). Plus besoin
de cliquer sur le bouton Vespry manuellement. Si Discord n'est ouvert
dans aucun onglet, le popup ouvre Discord avant.

**Bouton lanceur renforcé** : z-index passé à 2147483647 (max int32) au
cas où Discord aurait ajouté un wrapper plus haut. `MutationObserver`
sur `document.body` remplace le polling 4s par une ré-injection
réactive ; le polling 8s reste en filet de sécurité. `console.log`
de debug pour faciliter les futurs diagnostics.

**Réinitialisation complète de Vespry** : section dans le footer du
popup avec bouton replié → modale de confirmation (liste ce qui sera
effacé : IndexedDB, préférences, planning, tuto, jeton capté) → exécution
+ récap. `src/ui/reset-vespry.ts` : purge `indexedDB.deleteDatabase('vespry')`
+ `chrome.storage.local` (clés `vespry.*` + jetons). Idempotent. 11
nouvelles clés i18n `reset.*` × 15 locales.

### Session 2026-05-21 — onboarding, tooltips, robustesse erreurs

**Tutoriel interactif au premier lancement** : `Tutorial.tsx` + 3 steps
(sélection serveurs/salons, panneau réglages, bouton Lancer). Spotlight via
box-shadow géante autour de l'élément ciblé, backdrop dim, bulle Preact
positionnée selon `step.placement`. Trigger au montage de l'overlay si flag
`vespry.tutoCompleted` absent. Bouton « Revoir le tutoriel » dans le popup
qui reset le flag. 16 clés i18n `tuto.*` × 15 locales.

**Tooltips d'aide contextuelle** : `HelpTip.tsx` (pastille `?` 16 px,
bulle au survol/focus, ARIA propre, Esc ferme). Branchés sur 7 endroits :
chiffrement, planification, format d'export, période, découpage des gros
salons, incrémental, opt-in signalement schéma. `CheckRow` étendu pour
accepter une prop `help?`.

**Section Confidentialité dédiée** : le toggle « signalement anonyme des
nouveaux champs Discord » est sorti de Filtres vers une section Privacy
propre. Wording reformulé en clair, tooltip explique ce qui part
exactement (juste le nom des champs, jamais le contenu).

**Bug filtres résolu** : le mode Simple par défaut masquait toute la
section Filtres, perçu comme « ne fonctionnent pas du tout ». Mode Avancé
activé par défaut au premier launch, choix persisté dans
`chrome.storage.local`. `stopPropagation` préventif sur tous les inputs
texte/date pour neutraliser les raccourcis globaux de Discord. Datalist
auteur en place (alimentation IDB en follow-up #57).

**Date du dernier export visible** : section Planification affiche
maintenant « dernier export auto · prochain », et sous le toggle
Incrémental « dernier export de ce serveur » (ou « aucun export
précédent »). Données depuis `controller.listRuns()` et
`saved.lastFiredAt`. Helpers `formatRelativePast` / `formatRelativeFuture`
extraits dans `src/ui/relative-time.ts` (partage popup + overlay).

**Audit patterns IA dans i18n + HTML** : 0 em-dash restant dans toutes
les chaînes user-facing (15 locales + `exporters.ts`). Tournures marketing
IA remplacées par du langage builder concret. Tests adaptés (un seul
ajustement : séparateur `·` au lieu de `—` dans l'en-tête TXT).

**Error Boundary Preact** : `src/ui/ErrorBoundary.tsx` wrappe maintenant
l'Overlay (via `mount.tsx`) et le popup. `componentDidCatch` →
`recordEvent` + UI fallback avec bouton « Signaler ce problème » qui
ouvre une issue GitHub pré-remplie. Plus d'écran blanc sur crash composant.
Audit des ~56 try/catch : `recordEvent` ajouté dans les muets critiques
(engine, controller, service-worker), commentaires `// silencieux:` sur
les muets intentionnels.

**Bouton « Signaler ce problème » étendu** : déjà présent dans l'overlay
(header), désormais aussi dans le footer du popup. Pré-remplissage
GitHub : version, navigateur, langue, 60 dernières erreurs captées,
champs Discord inconnus rencontrés. Aucun jeton, aucun contenu de
message dans le rapport.

### Session 2026-05-19 — features Discord HTML + UX planification + sécurité

**Rendu HTML enrichi (parité DCE/Discrub)** :

- Avatars utilisateurs téléchargés et intégrés en image (au lieu de la
  pastille HSL). `urlToPath` résolvait déjà les URL ; juste à brancher
  côté `avatarChip()`.
- Emojis custom Discord (`<:nom:id>`, `<a:nom:id>`) rendus en `<img>`
  depuis `cdn.discordapp.com/emojis/{id}.{ext}` quand téléchargés
  (sinon `:nom:` texte en fallback).
- Vidéo / audio en lecteur natif (`<video controls preload=none>` /
  `<audio controls>`) au lieu d'un lien-chip. `preload=none` évite la
  saturation navigateur sur archives multi-médias.
- Mentions Discord en pilule colorée avec `data-user-id` / `data-role-id` /
  `data-channel-id` (couleurs séparées user / rôle / salon).
- Bot tag (badge bleu « BOT ») à côté du nom d'auteur quand
  `author.bot === true`.
- @media print : thème clair forcé, URL des liens imprimées, pas de
  coupure de message entre pages.
- `safeHref()` whitelist http(s) / mailto sur tous les `href` issus
  d'embeds Discord — sécurité XSS contre `javascript:` URL.
- Regex auto-lien markdown ne capture plus la ponctuation finale.

**Bouton CTA & UX export** :

- Libellé dynamique : « Lancer l'exportation » par défaut, « + Ajouter
  à la file » quand un export tourne déjà (plus de mention trompeuse
  d'une file inexistante).
- Shift+clic sur les messages dans l'aperçu central → sélection en
  intervalle (façon Finder / Gmail).
- Modale d'avertissement « gros export » basée sur l'estimation
  **messages** (et non plus salons) — seuil 10 000 messages estimés.
  Pré-flight `~1-3 s` au clic via `controller.estimate()`.
- Format défaut HTML seul (au lieu de JSON + HTML cochés ensemble).
- Section PasswordSection corrigée (CSS manquant) : bouton œil intégré
  au champ, badge « 🔒 Chiffrement activé » dès qu'un mot de passe est
  tapé, jauge de force visible.
- Marges du panneau Vespry resserrées (86vw sur grand écran au lieu de
  70vw).
- Animation subtile du logo hibou (saut toutes les 8 s, désactivé sous
  `prefers-reduced-motion`).
- Crédit éditeur dans le footer : « © {année} L'Atelier de Sam — fait
  avec passion par Samuel Muselet », année dynamique.
- Modale d'avertissement ToS Discord au premier export (lien officiel,
  rappel d'usage privé, opt-out « ne plus afficher »).

**Progression d'export** :

- Pré-comptage des messages via API search Discord au démarrage du run
  pour pondérer la barre par messages réels. Fin du « saut à 80 % puis
  blocage ».
- Dichotomie 1 niveau (snowflake midpoint) sur les salons plafonnés à
  8000 messages, pour estimer jusqu'à ~16 000 précisément.
- Rolling adjust pendant le run : si la réalité dépasse l'estimation
  initiale, on étire — jamais de barre bloquée à 100 %.
- Concurrence pré-comptage baissée à 3 workers parallèles (cascade
  429 évitée).
- Helper `progressPct` partagé entre overlay, popup, badge icône,
  bouton lanceur.

**Système de planification d'export récurrent** :

- Renommé « Backup automatique du serveur » avec texte d'aide explicite
  (incrémental + tous salons accessibles).
- Carte « Planning actif » dans le popup : serveur, fréquence,
  prochaine occurrence, dernière exécution réussie.
- Badge icône teinté ambre quand l'export en cours vient d'un déclenchement
  planifié (vs bleu pour manuel).
- Fix race condition : `lastFiredAt` mis à jour dans storage sans
  re-déclencher `syncScheduledAlarm`.
- Fix bug Firefox : `chrome.alarms` câblé dans l'event page (avant ce
  fix, la planification ne se déclenchait jamais sur Firefox).

**Historique des exports** :

- Section « Exports récents » dans le popup (10 derniers runs lus
  depuis IDB). Statut coloré (completed / partial / failed / paused).
- Bouton suppression irréversible par entrée.
- Estimations + métadonnées exposées via commandes `list-runs` et
  `delete-run`.

**Threads et noms de fichiers** :

- Threads (types 10/11/12) préfixés par le nom du salon parent dans
  le nom du fichier d'export (`général.questions-sam.json` au lieu de
  `questions-sam.json`).

**JSON agent-ready** :

- Enveloppe enrichie : `$schema`, `vespryVersion`, `exportedAt`,
  `guild{id,name}`, `channel{id,name,type,typeName}` (enum lisible),
  `messages[].typeName`.
- Champs Discord snake_case originaux préservés (forward-compat).
- Identique entre chemins bulk et streaming.

**CSV / TXT** :

- CSV : BOM UTF-8 (compatibilité Excel Windows) + colonnes
  `ChannelID,Channel,ChannelType` en tête.
- TXT : typage des attachments (`[image:...]`, `[video:...]`,
  `[audio:...]`, `[file:...]`).

**Sécurité, privacy, légal** :

- Whitelist protocole sur `<a href>` (XSS major fixé).
- PRIVACY.md reformulé : 6 sorties réseau au lieu de 3 documentées,
  ajout sections « GitHub Raw / Worker Cloudflare / API GitHub ».
  Formulation token Discord rectifiée (« accessible uniquement par
  Vespry », pas « chiffré par le navigateur »).
- `host_permissions` Firefox élargies aux 3 endpoints auxiliaires.
- LICENSE : copyright à jour.
- `package.json` : `author`, `homepage`, `repository`, `bugs`.
- `vellum-0.1.0.zip` (artefact pré-rebrand) supprimé du repo.
- `*.zip` ajouté au `.gitignore`.

**Popup** :

- Bannière update : `checkForUpdate()` câblé, propose une release plus
  récente quand `api.github.com/.../releases/latest` en a une.

**Robustesse Firefox** :

- Port `vespry-keepalive` réellement câblé côté `RemoteController`
  (auparavant déclaré dans le background sans jamais être ouvert
  côté UI — l'event page Firefox pouvait s'endormir mid-export).

**Tests** :

- 173 tests verts (était 142 en début de session, +31 tests). Couverture
  progressPct, buildJsonEnvelope, dichotomie estimation, rolling adjust,
  XSS protocole, avatars/emojis/mentions/bot tag/vidéo/audio rendus HTML.

### Polish UX (2026-05-18)

- **Bouton CTA** : « Lancer l'exportation » par défaut, devient « + Ajouter
  à la file » uniquement si un export tourne déjà — plus de mention
  trompeuse d'une « file » qui n'existe pas encore.
- **Barre de progression fluide** : pré-comptage des messages par salon
  via l'API search Discord (`total_results`) au démarrage du run, puis
  pondération `messages / estimatedTotal`. Fin du saut à 80 % suivi d'un
  blocage. Fallback gracieux sur `channelsDone/channelsTotal` si search
  API échoue.
- **Overlay responsif** : largeur 70vw sur grand écran (15 % de marge à
  gauche et à droite), repli à 94vw sous ~1100 px, plafond 1800×1200 px
  pour les 4K/5K.
- **Animation hibou** : le logo OwlMark fait un saut subtil toutes les 8 s
  (squash+stretch CSS, 0,5 s). Désactivé sous `prefers-reduced-motion`.
- **Format d'export par défaut** : HTML seul (au lieu de JSON+HTML cochés
  ensemble). JSON/CSV/TXT à un clic.
- **Avertissement ToS Discord** au premier export — modale explicite
  (lien `https://discord.com/terms`, recommandation d'usage privé),
  checkbox « ne plus afficher » persistée.
- **Crédit éditeur** dans le footer overlay : « © {année} L'Atelier de
  Sam — fait avec passion par Samuel Muselet », année calculée
  dynamiquement.
- **Cohérence patches** (audit UX) : zip pas encore prêt affiche
  désormais « ⏳ Préparation de l'archive… » au lieu d'une barre 100 %
  silencieuse ; export incrémental sans run précédent logge clairement
  « premier export complet » au lieu de rester silencieux.

### Exports — qualité (2026-05-18, suite audit comparatif vs DCE/Discrub)

- **JSON enveloppe agent-ready** :
  `$schema`, `vespryVersion`, `exportedAt`, `guild{id,name}`,
  `channel{id,name,type,typeName}`, et `messages[].typeName` (enum
  lisible : `"REPLY"`, `"CHANNEL_PINNED_MESSAGE"`…). Champs Discord
  snake_case natifs préservés (forward-compat). Identique entre chemins
  bulk et streaming.
- **CSV BOM UTF-8** + colonnes `ChannelID,Channel,ChannelType` ajoutées
  en tête → Excel Windows n'écrase plus les accents/emojis, CSV
  concaténés multi-salons restent exploitables.
- **HTML imprimable** : `@media print` ajouté — thème clair forcé, pas
  de coupure de message entre pages, URL des liens imprimée. Vespry est
  le premier (vs DCE/Discrub) à le gérer.
- **Markdown URL fix** : la regex auto-linkifier absorbait la ponctuation
  terminale (`https://x.com/foo.` → 404). Désormais relâchée hors du
  `<a>`.

### Légal (2026-05-18)

- **LICENSE** : copyright à jour (« Samuel Muselet (L'Atelier de Sam)
  and Vespry contributors », fin du nom « Vellum contributors »).
- **PRIVACY.md** autonome (politique de confidentialité — éditeur,
  données traitées, 3 sorties réseau opt-in, conformité RGPD, contact,
  procédure de droits).
- **package.json** : `author`, `homepage`, `repository`, `bugs` ajoutés.
- **README** : sections Vie privée + Contact ajoutées, mention
  non-affiliation Discord Inc., crédit éditeur en bas.

### Firefox

- `chrome.alarms` câblé dans `firefox/background.ts` — la planification
  daily/weekly tire désormais réellement sur Firefox (auparavant l'UI
  fonctionnait mais aucun déclenchement, bug silencieux découvert en
  audit pré-publication).


### Moteur d'export

- Capture du jeton de session Discord (interception fetch/XHR, monde MAIN).
- Moteur increvable : checkpoint IndexedDB, reprise après crash / reboot /
  fermeture d'onglet, couvert par les tests automatiques.
- Client API Discord (pagination, back-off 429, gestion 401/403/404).
- Sortie agent-ready : JSON par salon, médias locaux, `INDEX.md`,
  `manifest.json`, zip streamé via Conflux.
- Médias personnalisables par type (images / vidéos / audio / fichiers),
  tout par défaut.
- Sélection des messages :
  - zones granulaires : période, auteur, mot-clé, mention, épinglés,
    `has:` image / vidéo / audio / sticker / embed / link, manuelle ;
  - combinaison ET / OU, négation par zone ;
  - sélection manuelle un-par-un en plus.
- Export incrémental : ne récupère que les messages postés depuis le
  dernier export du même serveur.
- Découpage des gros salons (0 / 5 000 / 10 000 / 25 000 messages par
  fichier).
- Quatre formats simultanés : JSON, HTML, CSV, TXT.
- Performance adaptative selon la machine : trois profils (`fast` /
  `balanced` / `low`) calculés à partir de `navigator.deviceMemory`,
  `hardwareConcurrency`, `performance.memory.jsHeapSizeLimit`. Bulk pour
  les machines costaudes, streaming pour les autres.
- Concurrence salons adaptative (1 à 3 en parallèle selon profil).
- Threads dans les DMs (en plus des threads serveur).
- Récupération opt-in des utilisateurs ayant réagi à chaque message.

### Interface

- Overlay autonome façon Discord, injecté en Shadow DOM.
- Modes Simple / Avancé, mémorisés.
- Thème clair / sombre automatique avec basculement manuel.
- File d'export multi-tâches séquentielle, détail 100 % et console
  temps réel.
- Badge d'icône avec pourcentage de progression.
- Bouton lanceur avec libellé `Vespry · X%`.
- Notifications de fin d'export, mise en pause, échec.
- Minimisation en widget de progression flottant.
- Footer « Mur des soutiens » : compteur animé, bandeau défilant des
  remerciements, paliers (1er, 10e, 100e…), accroche du prochain palier.
- Aperçu central des messages : markdown rendu, réponses citées,
  réactions, stickers, embeds, médias inline.

### Phase 2 — Suppression bulk de messages cochés

- Bouton « Supprimer la sélection » dans le mode Avancé, visible
  uniquement quand au moins un message est coché.
- Modale dédiée affichant nombre + salon, exigeant la frappe du mot
  `SUPPRIMER` (FR) / `DELETE` (EN) avant que le bouton rouge s'active.
- Suppression sérielle ≈ 5/s pour rester dans les rate-limits Discord.
- Idempotente sur 404 (message déjà disparu côté Discord).
- 403 forbidden tracé en console, ne casse pas la file.
- File de purge sérialisée dans `controller.purgeQueue`, progression
  visible dans la UI.

### Phase 3 — Planification d'export récurrent

- Section « Planifier un export » dans le mode Avancé.
- Daily / Weekly à une heure UTC fixe (24 plages horaires).
- Un planning actif à la fois, persisté dans `chrome.storage.local`.
- Réveil via `chrome.alarms`, resync sur startup / install / changement
  storage.
- Export incrémental + médias par défaut + JSON+HTML par défaut au
  déclenchement (réglages utilisateur préservés).
- Notification si l'export planifié rate (Discord déconnecté, par ex.).

### Phase 3 bis — Templates de nom de fichier

- Champ « Nom du fichier zip » dans le mode Avancé.
- Placeholders : `{guildName}`, `{date}` (ISO YYYY-MM-DD), `{datetime}`
  (YYYY-MM-DDTHHMM).
- Aperçu en direct du nom final.
- Sanitization cross-OS (Windows interdit `<>:"/\|?*`).
- Persistance dans `chrome.storage.local`, défaut `vespry-{guildName}`.

### Phase 4 — Chiffrement AES-256

- Section « Chiffrer l'export » dans le mode Avancé.
- Wrapper zip AES-256 (encryptionStrength 3) via `@zip.js/zip.js` —
  ouvrable par 7-Zip, Keka, WinRAR.
- Le mot de passe ne quitte jamais la RAM : non persisté, scrubbé du
  `manifest.json` côté packager.
- Jauge de force du mot de passe (empty / weak / medium / strong).
- Toggle visibilité, message clair sur l'irrécupérabilité en cas
  d'oubli.

### Multi-navigateur

- Build Chrome MV3 (`dist/`) via Vite + `@crxjs/vite-plugin`.
- Build Microsoft Edge identique (Chromium, même `dist/`).
- Build Firefox MV3 (`dist-firefox/`) — moteur déplacé du document
  offscreen vers une event page, port `vespry-keepalive` pour empêcher
  Firefox de mettre la page en sommeil pendant un export long.
  `chrome.alarms` câblé dans l'event page pour parité Schedule.
  `web-ext lint` 0 erreur, 3 warnings (libs externes connues,
  documentées dans `docs/publishing/firefox.md`).
- `data_collection_permissions` (`authenticationInfo` +
  `personalCommunications`) déclarés pour AMO post-EU AI Act.

### Internationalisation

- 15 langues : 🇬🇧 English, 🇫🇷 Français, 🇩🇪 Deutsch, 🇪🇸 Español,
  🇮🇹 Italiano, 🇵🇹 Português, 🇳🇱 Nederlands, 🇵🇱 Polski, 🇫🇮 Suomi,
  🇹🇷 Türkçe, 🇷🇺 Русский, 🇯🇵 日本語, 🇰🇷 한국어, 🇨🇳 中文, 🇮🇳 हिन्दी.
- 217 clés par locale (parité exacte), interpolation avec `{x}`.
- Détection automatique de la langue du navigateur, repli EN.
- Configuration Crowdin (`crowdin.yml`) prête, intégration GitHub Crowdin
  à brancher côté plateforme.

### Confidentialité

- Tout en local : aucune donnée n'est envoyée à un serveur Vespry par
  défaut.
- Trois sorties réseau, toutes explicites : Discord (l'API qu'on
  exporte), Stripe (dons uniquement, popup), télémétrie de schéma
  (opt-in défaut OFF).
- Module de télémétrie auditable en moins de 80 lignes
  (`src/engine/schema-report.ts`) — payload strict :
  `{ version, locale, fields[] }`.
- Diagnostics inhibés en production sauf opt-in.

### Mur des soutiens

- Service `vespry-donors` (Cloudflare Worker + D1) :
  ingestion des webhooks Stripe + GitHub Sponsors, flux public des
  donateurs, modération. Voir `donor-service/README.md`.
- Stripe Checkout via popup depuis l'overlay, sans collecter de carte
  côté Vespry.

### Qualité

- TypeScript strict, pas de `any`.
- 142 tests unitaires (vitest), CI verte sur chaque push.
- `web-ext lint` 0 erreur côté build Firefox.
- Documentation de soumission : `docs/publishing/chrome.md`,
  `docs/publishing/edge.md`, `docs/publishing/firefox.md`.
