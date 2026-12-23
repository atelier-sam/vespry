---
id: backup
slug: backup-discord-server-messages
group: 0
nav: Back up a server
navline: Messages, not roles or settings
title: How to back up the messages of a Discord server
desc: Save the messages and files of a Discord server, then update the backup every day or week. What a message backup covers and what it leaves out.
seo: How to Back Up a Discord Server’s Messages
updated: 2026-12-23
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

An automatic backup is an export that Vespry repeats by itself.

1. Tick your channels and set up the export as usual.
2. Just above the Launch button, choose "Repeat automatically", daily or weekly, and the time.
3. Click **Launch and schedule**. The first export starts right away.

After that, Vespry keeps the same channels and settings, fetches only the new messages and saves the .zip in your downloads. When there is nothing new, it creates no file. The "Automatic backup" tab shows the next run, and lets you change the time or stop it. One backup runs at a time, for one server.

You need a Discord tab open in that browser. If none is open at that hour, the backup waits for the next time you open Discord. On a computer that is always off at night, choose a time when you are at the keyboard.

If a chosen channel is deleted, Vespry tells you and carries on with the others. If the whole server is gone, the backup stops. The .zip files already saved stay on your computer.

Vespry does not keep your password, so automatic .zip files are not encrypted.

## Before a server closes

When a server is deleted, its messages go with it. If you hear that one is closing, start with the channels you care about most. Vespry reads slowly on purpose, so leave yourself a day for a large server, not an hour.

## What you cannot do with it

You cannot import the backup into another server or into another chat app. It is an archive for reading, searching and processing.

## Ask first

If you do not run the server, ask the people who do. Saving hundreds of other people's messages is not a neutral act, and in Europe the GDPR can apply to what you do with them.
