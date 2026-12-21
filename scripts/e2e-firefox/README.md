# Banc Firefox de Vespry

Exécuter depuis la racine du dépôt **sur l’Unraid**, avec Node 22+, npm,
Docker, `zip` et `charge`.

```sh
npm ci
CHARGE_PROJET=vespry charge court -- npm run build:firefox
scripts/e2e-firefox/run.sh
```

Le banc archive `dist-firefox` en XPI et l’installe temporairement via
geckodriver dans un profil Firefox neuf par scénario. Le conteneur utilise
le réseau Docker `none`. Ses trois noms Discord pointent sur un serveur HTTPS
local, qui partage les réponses du banc Chromium. Le cadencement du paquet
Firefox reste actif.

Le répertoire `.test-profile-firefox.*` affiché au lancement contient le journal
geckodriver et la capture après rechargement. Si le salon reste inaccessible,
le banc capture l’état du panneau à l’échec. On peut sélectionner un scénario
avec `scripts/e2e-firefox/run.sh --test-name-pattern='…'`.
