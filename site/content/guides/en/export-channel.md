---
id: export-channel
slug: export-discord-chat-history
group: 0
nav: Export a channel
navline: The whole history, step by step
title: How to export Discord chat history
desc: Save a Discord channel with its replies, images and voice messages to a file on your computer, in HTML, PDF, Excel, JSON, CSV or TXT, step by step.
seo: How to Export Discord Chat History, Step by Step
updated: 2026-12-15
published: 2026-12-15
next: [export-dms, ban, resume]
---
Discord has no button for saving a channel. Its own data request only sends back the messages you wrote yourself, with attachments as links. To keep a whole conversation, you need another tool. Here is how to do it with Vespry, a free browser extension.

Read [what we know about account bans](@ban) first. Discord's terms forbid automating a user account, and no export tool is free of risk.

## Export a channel with Vespry

1. [Install Vespry](@install) and open `discord.com` in that browser. Sign in as usual. The desktop app does not work, because extensions cannot reach it.
2. Click the **Vespry** button at the top right of Discord.
3. Pick the server on the left, then tick one or more channels. Click a channel name to read it before you export.
4. On the right, choose the formats and the media to include. Leave the dates empty to take the whole history.
5. Click **Launch export**. The `.zip` lands in your downloads when it is done.

You can leave the panel while it works, as long as the Discord tab stays open. If you close the tab, the export waits and carries on the next time Discord is open.

## Which format to pick

| You want to | Pick |
|---|---|
| Read it later, with the pictures | HTML |
| Search it or keep it as plain text | TXT |
| Sort and count in a spreadsheet | Excel / CSV |
| Feed a script or an AI tool | JSON |

You can tick several and get them all from a single export. For a PDF, open the HTML page and press "Print or save as PDF" at the top. If you only want the pictures and files, pick "Media only".

## How long it takes

Vespry reads 100 messages at a time and waits 1.5 to 3.5 seconds between reads, on purpose. Count about four minutes for 10,000 messages, and about an hour for 100,000 with the pause it takes along the way. Images and videos come on top.

## What is in the .zip

One file per channel for each format, the media sorted into folders, and an `INDEX.md` that lists everything. The images are stored in the archive, so they still open after Discord's own links expire. The [file format is documented](https://github.com/atelier-sam/vespry/blob/main/docs/SCHEMA.md).

## What it cannot do

It saves what is on Discord when you run it. A message deleted before the export is gone, and Vespry cannot bring it back.
