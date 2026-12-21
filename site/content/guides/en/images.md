---
id: images
slug: download-all-images-discord-channel
group: 0
nav: Download every image
navline: All the pictures of a channel
title: How to download all images from a Discord channel
seo: Download All Images From a Discord Channel
desc: Save every picture of a Discord channel, server or DM in one go, at its original size, sorted into folders. Free, with no limit on the number of images.
updated: 2026-12-21
published: 2026-12-21
next: [export-channel, backup, ban]
---
Discord lets you save pictures one by one. To take all of them, you need a tool that reads the whole channel. Vespry does it for a channel, a full server or a direct message, and stores the files in a single `.zip`.

[Read about account bans](@ban) before you start. Discord's terms forbid automating a user account, and that covers image downloaders too.

## Take only the pictures

1. [Install Vespry](@install), open `discord.com` in that browser and sign in.
2. Click the **Vespry** button at the top right of Discord, then tick the channels you want.
3. Under **Media to download**, keep **Images** and turn off videos, audio and files.
4. Switch the settings to **Advanced**. In the filters, turn on **Image** so that messages without a picture are left out.
5. Click **Launch export**.

## Where to find them

In the `.zip`, open the `media` folder. It has one subfolder per channel, with the pictures at the size Discord stores. Avatars and custom emojis are kept apart, in `avatars` and `emojis`.

The export also contains the messages, so you know who posted each picture and when. The HTML page shows them in their place in the conversation.

## Videos, voice messages and files

The same setting takes them. Turn on **Videos**, **Audio** or **Files** and leave the rest off. Videos weigh the most, so check your free disk space first.

## Why save them now

Links to Discord attachments expire after about a day. A list of links copied today will not open next week, while pictures stored in the archive still will.

If a message was deleted before the export, its picture is gone with it.
