#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
ROOT=$(pwd)
OUT=$(mktemp -d "$ROOT/.test-profile-firefox.XXXXXX")
IMAGE=selenium/standalone-firefox:4.55.0-20261212

# npm run build:firefox produit exactement le répertoire utilisé pour le paquet.
(cd dist-firefox && zip -qr "$OUT/vespry.xpi" .)
printf 'Résultats Firefox : %s\n' "$OUT"
CHARGE_PROJET=vespry CHARGE_SESSION=firefox-reel charge court -- docker run --rm --init \
  --network none --add-host discord.com:127.0.0.1 \
  --add-host cdn.discordapp.com:127.0.0.1 --add-host media.discordapp.net:127.0.0.1 \
  --label net.unraid.docker.managed=dockerman --label net.unraid.docker.icon=https://raw.githubusercontent.com/atelier-sam/vespry/main/src/assets/icon-128.png \
  --label net.atelier-sam.projet=vespry --label 'net.atelier-sam.role=essai local Firefox de Vespry' \
  --label net.atelier-sam.nature=test --label net.atelier-sam.depot=gitea:gitea/vespry \
  --label "net.atelier-sam.cree-le=$(date +%F)" \
  --user 0:0 -e HOME=/tmp --shm-size=512m \
  --mount "type=bind,source=$ROOT,target=/work,readonly" \
  --mount "type=bind,source=$OUT,target=/results" \
  --mount "type=bind,source=$(realpath "$(command -v node)"),target=/usr/local/bin/vespry-node,readonly" \
  --workdir /work --entrypoint /usr/local/bin/vespry-node "$IMAGE" \
  --test --test-concurrency=1 "$@" scripts/e2e-firefox/firefox.test.mjs
