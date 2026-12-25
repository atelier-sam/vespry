---
id: firefox
slug: discord-chat-exporter-firefox
group: 1
nav: With Firefox
navline: Install and first export
title: A Discord chat exporter for Firefox
seo: Discord Chat Exporter for Firefox, Free Add-on
desc: Export Discord channels, servers and DMs from Firefox with a free add-on published on Mozilla's store. What it does, how to install it and what it needs.
updated: 2026-12-21
published: 2026-12-21
next: [export-channel, ban, alternative]
---
Most Discord exporters are made for Chrome. Vespry is on [Mozilla's add-on store](https://addons.mozilla.org/firefox/addon/vespry-discord-export/) with the same features as the Chrome version, free and with no message limit.

## Install it

1. Open [Vespry on Firefox Add-ons](https://addons.mozilla.org/firefox/addon/vespry-discord-export/) and click **Add to Firefox**. You need Firefox 142 or newer.
2. Open `discord.com` in Firefox and sign in. If Discord was already open, reload the tab.
3. The **Vespry** button appears at the top right of Discord.

From there, [exporting a channel](@export-channel) works the same as in any other browser.

## What it saves

Whole servers, single channels, threads, forums, direct messages and group chats, with their pictures, videos, voice messages and files. You choose between HTML, Excel, JSON, CSV and TXT, or take several at once.

If Firefox closes or updates in the middle of an export, Vespry [carries on from the last saved batch](@resume).

## What Mozilla's store tells you

The page lists the permissions Vespry asks for and the data it handles. It needs access to Discord, because that is what it exports. Your messages go into the file you download and no Vespry server receives them. The [source code](https://github.com/atelier-sam/vespry) is public, and Mozilla gets it with each version.

## Before your first export

The browser does not change the rules: Discord's terms forbid automating a user account, in Firefox as in Chrome. Read [what we know about bans](@ban) first.
