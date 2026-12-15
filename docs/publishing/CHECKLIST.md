# Pré-vol publication — Vespry 1.1.0

Checklist consolidée de la première mise en ligne sur les trois stores.
Détail par store : `chrome.md`, `edge.md`, `firefox.md`. Ce fichier est la
**source de vérité unique** de l'état de préparation.

## 1. Santé du code — ✅ vérifié 2026-11-08 (d7162d2)

| Vérif | Commande | État |
|---|---|---|
| Types stricts | `npm run typecheck` | ✅ 0 erreur |
| Tests unitaires | `npm run test` | ✅ 448/448 (34 fichiers) ; worker 56/56 |
| Build Chrome | `npm run build` → `dist/` | ✅ |
| Build Firefox | `npm run build:firefox` → `dist-firefox/` | ✅ |
| Lint AMO | `npm run firefox:lint` | ✅ 0 erreur, 0 notice, 2 warnings (libs) |
| TODO/FIXME résiduels | `grep -rn TODO src/` | ✅ aucun |
| Migration org `atelier-sam` | `git grep ateliersam86` | ✅ aucun résidu |

Version : celle de `package.json` du commit livré (`CHANGELOG.md` à jour).
Pour une nouvelle version : `node scripts/stamp-version.mjs X.Y.Z`, commit,
tag `vX.Y.Z` — voir §5.

## 2. Artefacts à soumettre

Produits par `bash scripts/build-artifacts.sh` dans `release/<version>/`
(gitignoré). Le script bâtit le COMMIT (HEAD, arbre propre exigé), pas l'arbre
de travail : il extrait `git archive`, fait `npm ci`, rejoue les portes (tsc,
tests, builds Chrome et Firefox, `web-ext lint` sans erreur), empaquette, puis
vérifie la version du manifeste et écrit `SHA256SUMS` avec le sha du commit.
Pas de GitHub Actions sur ce chemin (Gitea d'abord, cf. §5).

| Store | Artefact |
|---|---|
| Chrome Web Store **et** Edge | `vespry-<v>.zip` |
| Mozilla AMO | `vespry_discord_export-<v>.zip` |
| AMO — code source (exigé MV3) | `vespry-source-<v>.zip` (le zip même dont le build est sorti) |

Avant upload, vérifier dans chaque zip : `manifest.json` à la racine,
`manifest_version: 3`, icônes 16/48/128 présentes (la version est vérifiée par
le script).

## 3. Métadonnées de fiche — prêtes à coller

- **Nom** et **description courte** : `public/_locales/<langue>/messages.json`
  (dans le paquet, traduits).
- **Description longue** : `listing/description.<langue>.md`, rendu par `publier-stores.mjs`. Images promo :
  `docs/brand/store-*.jpg` (rendues par `scripts/brand/store-tiles.mjs`).
- **Justifications de permissions** : tableaux dans `chrome.md` / `edge.md`.
- **Déclaration données** : *Authentication information* + *Personal
  communications* ; sur Chrome aussi *Website content* (images et fichiers des
  messages).
- **Politique de confidentialité (URL)** :
  `https://github.com/atelier-sam/vespry/blob/main/PRIVACY.en.md` (la version française `PRIVACY.md` fait foi)
  (⚠️ ancre GitHub avec tiret initial car le titre porte un emoji).
- **Notes reviewers** : blocs prêts dans `chrome.md` (§ Avis aux reviewers) et
  `edge.md` (§ 7 Notes for certification).

## 4. Captures d'écran — ✅ générées (1280×800)

Produites **sans session Discord réelle** (zéro fuite de serveurs privés) :
un harnais (`scripts/screenshots/`) rend le **vrai** overlay et le **vrai**
moteur `toHtml` avec des données synthétiques (cast Sora / Kitsune / Tanuki),
capturés en 2× puis rééchantillonnés en 1280×800 exact.

```sh
VESPRY_VERSION=1.1.0 node scripts/screenshots/capture.mjs en-US   # -> docs/screenshots/en/
VESPRY_VERSION=1.1.0 node scripts/screenshots/capture.mjs fr-FR   # -> docs/screenshots/fr/
node scripts/screenshots/gen-logo.mjs                             # logo-300 (tuile Edge)
```

Sur un Mac en français, la capture anglaise montre les champs de date en
jj/mm/aaaa : passer le Chromium de test en anglais le temps de la capture
(commande en tête de `capture.mjs`). `PLAYWRIGHT_CHROME=<chemin>` force le
binaire si celui de Playwright manque.

Dans `docs/screenshots/en/` et `fr/` : `overlay.png`, `advanced.png`,
`multi-select.png`, `export-done.png`, `html-export.png` (la démo et
l'interface suivent la langue ; mur des soutiens vide, comme en vrai).
`docs/screenshots/logo-300.png` : tuile Edge 300×300.

### Fiches détaillées et images des boutiques

- `listing/description.<langue>.md` : texte commun, dans les langues de
  `public/_locales`. `listing/permissions.<firefox|chrome>.<langue>.md` : la
  liste des autorisations, dans les mots de chaque navigateur.
- `images/index.html?n=1..5&l=en|fr` compose les cinq images 1280×800 à partir
  des captures réelles de `images/src/`. Servir la RACINE du dépôt en HTTP
  local, ouvrir la page et la photographier à 1280×800 vers `images/<l>-<n>.png`.

```sh
node scripts/publier-stores.mjs firefox-fiche              # nom, résumé, description, site
node scripts/publier-stores.mjs firefox-images             # images et légendes
node scripts/publier-stores.mjs fiche-texte chrome fr      # texte brut à coller (Chrome, Edge)
```

Chrome verrouille la fiche pendant un examen, et l'API ne sait pas la modifier :
coller les textes dans la console une fois la version acceptée.

### Images du README (bannière, boutons de don)

```sh
node scripts/brand/render.mjs   # -> docs/brand/hero-<en|fr>-<dark|light>.png, donate-<en|fr>-<3|5|10|custom>.png
```

À relancer après les captures (la bannière reprend `overlay.png`) ou quand un
libellé de palier change dans `src/locales`.

## 5. Mise en ligne — actions de Sam (externes)

1. **Release Gitea** : tag annoté `vX.Y.Z` poussé sur Gitea SEULEMENT, Release
   créée par l'API Gitea avec les zips de `release/<v>/` et `SHA256SUMS` en
   pièces jointes.
   **Miroir GitHub** : un robot y publie `main` et les étiquettes en une à deux
   minutes ; tout envoi direct est refusé. Attendre que l'étiquette y soit
   (`git ls-remote https://github.com/atelier-sam/vespry.git refs/tags/vX.Y.Z`),
   puis créer la Release sur cette étiquette existante, mêmes pièces jointes,
   notes en anglais qui commencent par les liens des fiches : c'est la page que
   voient les visiteurs, et le lien « release » du README. Si l'étiquette
   n'arrive pas, lire les tickets du dépôt Gitea : le robot y dit son refus.
2. **Chrome Web Store** — ✅ 1.1.1 soumise le 15/12/2026, publication
   automatique à l'acceptation. ID `fmlkibelgdmndpeafnjkcijdohphjcpb`.
3. **Microsoft Edge** — compte Partner Center (gratuit), **même zip**, logo
   300×300, justifications par permission, soumettre. Review 1-3 j.
4. **Mozilla AMO** — compte dev (gratuit), upload du zip Firefox **+ zip
   source**, métadonnées, soumettre. Review 1-3 j.
   ✅ **Publié le 12/11/2026** (1.1.0, soumis le 09/11, contrôle automatique
   passé, approbation « provisoire » : un relecteur humain peut encore
   demander des changements) :
   https://addons.mozilla.org/firefox/addon/vespry-discord-export/
5. **donor-service** — vérifier que le Worker
   `https://vespry-donors.sam-muselet.workers.dev` répond (optionnel ; le
   footer « Mur des soutiens » échoue proprement sinon).

## 6. Après publication

- Remplacer les badges « coming soon » / « bientôt » de `README.md` et
  `README.fr.md` par les liens des fiches store. Firefox fait le 12/11/2026
  (badge dynamique shields.io `amo/v`, il suit la version publiée). Le lien
  d'accueil du dépôt GitHub est passé de la page de dons à la fiche AMO, seule
  installation par un store à cette date ; il ira sur la fiche Chrome Web
  Store quand elle existera (la plupart des visiteurs sont sous Chromium).
- **Versions suivantes** : `scripts/publier-stores.mjs` envoie les zips de
  `release/<v>/` par les API de Firefox et de Chrome, après contrôle des
  empreintes (commandes en tête du script). Firefox prouvé le 15/12/2026 avec
  la 1.1.1 ; côté Chrome, seule la lecture d'état est prouvée (l'envoi est
  impossible pendant un examen). Edge à ajouter quand le compte existera.

## 7. Vitrine GitHub — ✅ 2026-11-08

- README anglais (`README.md`) et français (`README.fr.md`), bannière sombre
  et claire, boutons de don vers `/donate?amount=3|5|10` du worker.
- Description, lien d'accueil (page de dons) et 20 sujets posés par
  `gh api repos/atelier-sam/vespry` (métadonnées seulement, autorisé).
- `.github/FUNDING.yml` : bouton Sponsor vers la page de dons.
- `SECURITY.md` : signalement privé.
- Reste à Sam (interface GitHub seulement, pas d'API) : image d'aperçu social
  (Settings → General → Social preview) : déposer
  `docs/brand/social-preview.png` (1280×640, rendu par `scripts/brand/render.mjs`).
