# Site public de Vespry

https://vespry.atelier-sam.fr : pages statiques en anglais (`/`) et en français
(`/fr/`), servies par Cloudflare. Mesure d'audience : Umami auto-hébergé, sans cookie ; les clics
d'installation (`data-umami-event`) y sont les conversions.

- `src/home.mjs`, `src/home-strings.mjs` : page d'accueil et ses textes.
  `src/strings.mjs` : textes communs. `content/guides/` : guides, un fichier par langue.
- `src/site.css`, `src/js/*.js` : tout le style et tous les comportements, sans
  dépendance ; les fichiers de `src/js/` sont mis bout à bout dans l'ordre de leur nom.
- `src/sample.mjs` : explorateur de fichiers et conversation de l'accueil, lus
  dans le VRAI export d'exemple `public/demo/<langue>/`, écrit par le moteur de
  l'extension (`node scripts/demo/build.mjs` à la racine du dépôt). À refaire
  quand le format d'export change.
- Vidéo de présentation (`public/video/`, montée dans `../video/`) : hébergée ici, sans YouTube. `worker.mjs` la sert
  par morceaux, ce que Safari exige et que les fichiers statiques de Cloudflare ne font pas (`node --test worker.test.mjs`).
- Page de soutien : le formulaire Stripe s'affiche dans la page (`src/js/70-support.js`
  et `donor-service`, `POST /checkout` avec `embedded`). Le script de Stripe
  n'est chargé qu'au clic sur « Donner ».
- `src/stores.json` : état des boutiques. Passer `live` à `true` change les
  boutons et les textes partout.
- `src/releases.mjs` : page des nouveautés, à compléter AVANT de changer `version` dans `stores.json`.
- Guides : `seo` = titre pour les moteurs, `updated` = date à changer avec le texte (sitemap compris).
- Après une mise en ligne : `node indexnow.mjs` (Bing, Copilot, ChatGPT). Ce sous-domaine seulement,
  jamais atelier-sam.fr.
- Les pages de confidentialité sont générées depuis `../PRIVACY*.md`.

## Le dessin : « la ronde de nuit »

- Le site est dans le monde de l'extension : couleurs de `src/ui/theme.css`,
  chouette lue dans `src/ui/owl.ts` (jamais recopiée), jaune du bec pour agir.
- Tout ce qui est dessiné tient dans une grille de pixels de 4 px (3 px au
  téléphone) : ciel tramé, sapins, coins entaillés, avancement en blocs. Le
  mouvement avance par cases (`steps()`), jamais en glissant.
- Titres en Jersey 10 (OFL, licence jointe), texte en Mona Sans, chasse fixe
  réservée au journal, aux fichiers et aux nombres.
- La démonstration parle comme le produit : lignes `log.*` de
  `src/locales/*.json`, lots de 100 messages. Rien n'y montre une fonction qui
  n'existe pas, et elle dit qu'elle est accélérée avec un serveur inventé.
- Sans JavaScript, tout le contenu reste lisible. Avec « réduire les
  animations », rien ne part seul.

```sh
npm install && npm run build   # -> dist/ ; échoue si un lien interne est mort
npx wrangler deploy            # CLOUDFLARE_EMAIL, _API_KEY et _ACCOUNT_ID requis
```
