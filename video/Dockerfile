# Image de rendu de la vidéo (sur l'Unraid, jamais sur le Mac).
# Node + les bibliothèques dont chrome-headless-shell a besoin + une police pour ✓ et ↻.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
      libnss3 libdbus-1-3 libatk1.0-0 libgbm1 libasound2 libxrandr2 libxkbcommon0 libxfixes3 \
      libxcomposite1 libxdamage1 libatk-bridge2.0-0 libpango-1.0-0 libcairo2 libcups2 \
      fonts-dejavu-core ca-certificates \
    && rm -rf /var/lib/apt/lists/*
LABEL net.atelier-sam.projet="vespry" \
      net.atelier-sam.role="rendu-video" \
      net.atelier-sam.nature="essai" \
      net.atelier-sam.depot="gitea/vespry" \
      net.atelier-sam.recette="video/README.md"
WORKDIR /w/video
