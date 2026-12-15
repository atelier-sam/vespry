# Discord export — Studio Kitsune

- Channels: **2**
- Messages: **14**
- Media downloaded: **16**

## How to read

- `html/<channel>.html` — readable page, Discord-style. Open it in a browser.
- `json/<channel>.json` — one file per channel, messages in chronological order. Each message has `id`, `timestamp`, `author`, `content`, `attachments`, `embeds`, `reactions`, `mentions`, `message_reference` (= a reply to an original message). Downloaded media carry a `localPath` field.
- `csv/<channel>.csv` — spreadsheet. `txt/<channel>.txt` — plain text.
- `media/` images · `video/` videos · `audio/` audio · `files/` other files — sorted by channel.
- `manifest.json` — statistics.
- Full format: [`docs/SCHEMA.md`](https://github.com/atelier-sam/vespry/blob/main/docs/SCHEMA.md).

## Channels

| Channel | Messages | Media | Files |
|---|--:|--:|---|
| sketches | 11 | 16 | `json/sketches.json` `html/sketches.html` `csv/sketches.csv` `txt/sketches.txt` |
| Playtest feedback | 3 | 0 | `json/sketches.Playtest feedback.json` `html/sketches.Playtest feedback.html` `csv/sketches.Playtest feedback.csv` `txt/sketches.Playtest feedback.txt` |
