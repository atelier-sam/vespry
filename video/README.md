# Vidéo de présentation de Vespry

Une vidéo d'environ 46 secondes, en anglais et en français, écrite en code avec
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
bruitages, note par note : aucun son emprunté, aucune licence à suivre. Tous les instants viennent
de `src/timing.ts`, lu aussi par les scènes : le son suit si une scène change de durée.

## La vraie interface, image par image

La fenêtre montrée est la VRAIE, jamais un dessin. `capture/stills.mjs` monte l'overlay dans le harnais des
captures (`../scripts/screenshots/`, scène `?scene=film`, serveur inventé Studio Kitsune), le pilote comme le
ferait une personne et photographie chaque état à l'échelle 2 : cases cochées, 77 paliers de l'export, reprise,
sauvegarde, et l'export HTML entier. `src/Screen.tsx` enchaîne ces images, bouge la caméra et dessine la souris
d'après les positions mesurées dans la page (`src/ui/<en|fr>.json`, dans git ; les images, elles, sont hors git).

Filmer l'écran en temps réel (Xvfb et ffmpeg) a été essayé puis abandonné : 23 images distinctes sur 207.

Écart connu : dans Discord, l'overlay hérite de la police « gg sans », propriétaire ; ici Mona Sans la remplace.

Sur l'Unraid, jamais sur le Mac (dépôt entier synchronisé, sans `node_modules` ni `out`), environ une minute :

```bash
docker build -t vespry-video-capture:1 video/capture/
docker run --rm --memory 4g --shm-size 1g -v "$PWD":/w vespry-video-capture:1 sh -c \
  'npm ci && node scripts/demo/build.mjs && npx vite build --config scripts/screenshots/vite.config.ts \
   && sh video/capture/tout.sh'
```

Une partie seulement : `node video/capture/stills.mjs fr-FR pick,backup`. Relire des images fixes du montage :
`npx remotion bundle --out-dir=out/bundle && node scripts/stills.mjs Intro-fr 200,480,900`.

## Rendre (sur l'Unraid, jamais sur le Mac)

```bash
docker build -t vespry-video-render video/
docker run --rm -v "$PWD":/w vespry-video-render sh -c 'npm ci && npm run audio && npm run typecheck && npm run render:en && npm run render:fr'
```

Les MP4 sortent dans `video/out/`. Pour retoucher en direct : `npm run studio`.
