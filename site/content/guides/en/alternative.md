---
id: alternative
slug: discordchatexporter-alternative
group: 1
nav: Compare the tools
navline: Vespry, DiscordChatExporter, Discrub
title: A DiscordChatExporter alternative that needs no token
desc: Vespry, DiscordChatExporter, Discrub and the paid extensions compared in December 2026, with what each one does better and the limits of the free plans.
seo: DiscordChatExporter Alternatives Compared
updated: 2026-12-24
published: 2026-12-15
next: [ban, export-channel, resume]
---
DiscordChatExporter is a good program and it is still the reference. People look for something else for two reasons: you have to copy your account token into it, and an export that stops has to start again. Vespry is an extension, so it works in the tab where you are already signed in, and it resumes.

I make Vespry. This comparison was checked on 15 December 2026, and the rows about messages and reactions on 24 December 2026, from each project's documentation and code.

| | Vespry | DiscordChatExporter | Discrub |
|---|---|---|---|
| What it is | Extension | Desktop app, command line | Extension, web app |
| Token to copy | No | Yes | No |
| Resumes after a crash | Yes | No | Yes |
| New messages only | Automatic | By hand, with a date | By hand, with a date |
| Scheduled backups | Built in | With cron or Task Scheduler | No |
| Formats | HTML, PDF, Excel, JSON, CSV, TXT | HTML, JSON, CSV, TXT | HTML, JSON, CSV, TXT |
| Encrypted .zip | Yes | No | No |
| Preview before export | Yes | No | Yes |
| Deletes and edits your messages in bulk | Yes, by date, word, attachment or link | No | Yes |
| Removes your reactions in bulk | Yes | No | Yes |
| Licence | MIT | MIT | Code visible, all rights reserved |
| Price | Free | Free | Free, with cosmetic extras |

## When to choose DiscordChatExporter

If you want a command line, a server with no browser, or a bot account. Exporting with a bot that the server has accepted is the one method Discord's rules allow, and DiscordChatExporter does it well. Vespry does not.

## When to choose Discrub

If you want to work from the data package that Discord sends you: Discrub opens it, Vespry does not. Both clean up your messages and reactions. Vespry can first save a .zip copy of the channels, and it deletes nothing if a message or an attachment is missing from it.

## The paid extensions

Two extensions near the top of the Chrome store say "free" and stop early:

- **DiscordSuite** exports 300 messages for free, in total and for good. Then it costs $4.99 a month or $24.99 a year. It writes PDF files directly, where Vespry goes through your browser's print window.
- **DiscordKit** exports 200 messages per task for free. Then it costs $8.99 a month or $47.99 a year.

Vespry has no limit and no paid plan. [Donations](@support) pay for it.

## The same risk for all of them

Every tool here that uses your own account goes against Discord's terms. [What we know about bans](@ban) applies to Vespry too.
