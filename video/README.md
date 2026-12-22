# Vidéo de présentation de Vespry

Une vidéo d'environ 38 secondes, en anglais et en français, écrite en code avec
[Remotion](https://www.remotion.dev) (licence gratuite jusqu'à trois personnes).
Elle reprend le monde du site : le ciel de nuit en pixels, la chouette de
l'extension (lue dans `../src/ui/owl.ts`), et le serveur inventé Studio Kitsune
de l'export de démonstration (`../site/public/demo/`).

| Scène | Fonctionnalité montrée |
|---|---|
| Ouverture | La chouette se pose, le nom s'écrit |
| Tout le salon | L'export de Discord ne garde que tes messages ; Vespry garde tout le salon |
| Choisir et lancer | Salons cochés, format HTML, JSON, CSV ou TXT, médias |
| Plantage et reprise | L'onglet plante, l'export reprend à son point de sauvegarde |
| Le .zip | Les fichiers sur ton disque, mot de passe AES-256 facultatif |
| Sauvegardes | Chaque jour ou chaque semaine, seulement les nouveaux messages |
| Fin | Gratuit, libre, sans compte |

Chaque phrase vient du site (`site/src/home-strings.mjs`). Rien n'est promis que le site ne dise déjà.

## Le son

`scripts/son.mjs` compose et synthétise la musique (chiptune, trois voies et un bruit) et les
bruitages, note par note : aucun son emprunté, aucune licence à suivre. Les débuts de scène sont lus
dans `src/Intro.tsx`, donc le son suit si une scène change de durée.

## Rendre (sur l'Unraid, jamais sur le Mac)

```bash
docker build -t vespry-video-render video/
docker run --rm -v "$PWD":/w vespry-video-render sh -c 'npm ci && npm run audio && npm run typecheck && npm run render:en && npm run render:fr'
```

Les MP4 sortent dans `video/out/`. Pour retoucher en direct : `npm run studio`.
