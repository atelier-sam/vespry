# Export Discord — Studio Kitsune

- Salons : **2**
- Messages : **14**
- Médias téléchargés : **16**

## Comment lire

- `html/<salon>.html` — page lisible façon Discord, à ouvrir dans un navigateur.
- `json/<salon>.json` — un fichier par salon, messages chronologiques. Chaque message : `id`, `timestamp`, `author`, `content`, `attachments`, `embeds`, `reactions`, `mentions`, `message_reference` (= réponse à un message d'origine). Les médias téléchargés portent un champ `localPath`.
- `csv/<salon>.csv` — tableur. `txt/<salon>.txt` — texte brut.
- `media/` images · `video/` vidéos · `audio/` audio · `files/` autres fichiers — rangés par salon.
- `manifest.json` — statistiques.
- Format complet : [`docs/SCHEMA.md`](https://github.com/atelier-sam/vespry/blob/main/docs/SCHEMA.md).

## Salons

| Salon | Messages | Médias | Fichiers |
|---|--:|--:|---|
| croquis | 11 | 16 | `json/croquis.json` `html/croquis.html` `csv/croquis.csv` `txt/croquis.txt` |
| Retours du playtest | 3 | 0 | `json/croquis.Retours du playtest.json` `html/croquis.Retours du playtest.html` `csv/croquis.Retours du playtest.csv` `txt/croquis.Retours du playtest.txt` |
