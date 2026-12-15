# Site public de Vespry

https://vespry.atelier-sam.fr : pages statiques en anglais (`/`) et en français
(`/fr/`), servies par Cloudflare, sans service tiers ni mesure d'audience.

- `src/strings.mjs` : textes. `content/guides/` : guides, un fichier par langue.
- `src/stores.json` : état des boutiques. Passer `live` à `true` change les
  boutons et les textes partout.
- `public/assets/` : composants de
  [taste-skill](https://github.com/Leonxlnx/taste-skill) (MIT, licence jointe).
- Les pages de confidentialité sont générées depuis `../PRIVACY*.md`.

```sh
npm install && npm run build   # -> dist/ ; échoue si un lien interne est mort
npx wrangler deploy            # CLOUDFLARE_EMAIL, _API_KEY et _ACCOUNT_ID requis
```
