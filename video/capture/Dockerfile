# Photographies de la vraie interface (sur l'Unraid, jamais sur le Mac).
# Même version de Playwright que package-lock.json (1.65.0).
FROM mcr.microsoft.com/playwright:v1.65.0-noble
RUN apt-get update && apt-get install -y --no-install-recommends fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*
LABEL net.atelier-sam.projet="vespry" \
      net.atelier-sam.role="capture-video" \
      net.atelier-sam.nature="essai" \
      net.atelier-sam.cree-le="2026-12-22" \
      net.atelier-sam.recette="video/README.md"
WORKDIR /w
