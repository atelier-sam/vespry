---
id: backup
slug: backup-discord-server-messages
group: 0
nav: Back up a server
navline: Messages, not roles or settings
title: How to back up the messages of a Discord server
desc: Save the messages and files of a Discord server, then update the backup every day or week. What a message backup covers and what it leaves out.
seo: How to Back Up a Discord Server’s Messages
updated: 2026-12-15
published: 2026-12-15
next: [resume, export-channel, ban]
---
People mean three different things by "Discord backup", so check that you are on the right page.

- **The messages and files of a server.** That is this page.
- **The structure of a server**, its channels, roles and permissions. Vespry does not save that. A server template or a backup bot does.
- **Backup codes** to get back into your account. They are in Discord's settings, under two-factor authentication.

## Save the messages the first time

1. [Install Vespry](@install) and open your server in the browser.
2. Click the **Vespry** button and pick the server.
3. Tick the channels that matter. The box at the top ticks them all, and on a big server that can take hours.
4. Choose HTML to read the backup and JSON if you may want to process it one day.
5. Click **Launch export**. Forums and threads are included.

You can only save the channels your account can read.

## Keep the backup up to date

The next export of the same server fetches only the messages posted since the last one. You can also let Vespry do it once a day or once a week.

A scheduled backup needs a Discord tab open in the browser. If none is open at that hour, it waits for the next time you open Discord. On a computer that is always off at night, choose a time when you are at the keyboard.

## Before a server closes

When a server is deleted, its messages go with it. If you hear that one is closing, start with the channels you care about most. Vespry reads slowly on purpose, so leave yourself a day for a large server, not an hour.

## What you cannot do with it

You cannot import the backup into another server or into another chat app. It is an archive for reading, searching and processing.

## Ask first

If you do not run the server, ask the people who do. Saving hundreds of other people's messages is not a neutral act, and in Europe the GDPR can apply to what you do with them.
