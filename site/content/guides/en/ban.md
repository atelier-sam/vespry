---
id: ban
slug: discord-export-ban-risk
group: 1
nav: The risk of a ban
navline: What is known, what is not
title: Can you get banned for exporting Discord chats?
desc: Yes, it can happen. What Discord's rules say, what users have reported since March 2026, what nobody knows, and how to lower the risk.
seo: Is DiscordChatExporter Safe? The Risk of a Ban
updated: 2026-12-21
published: 2026-12-15
next: [export-channel, alternative, export-dms]
---
Yes, it can happen. Most exports go through without trouble, but Discord's rules are on its side and people have reported sanctions. If losing your account would be serious, use Discord's own data request and nothing else.

I make an export tool, so read this knowing that. Everything here links to its source.

## What Discord says

[Discord's terms](https://discord.com/terms) forbid scraping the service, and automating a user account is against its rules. They do not name export tools. They do not make an exception for saving your own conversations either.

## What users have reported

Since 1 March 2026, [a long thread on DiscordChatExporter](https://github.com/Tyrrrz/DiscordChatExporter/issues/1497) has collected reports of forced logouts, password resets, temporary restrictions and, in some cases, suspended accounts. [Discrub has a similar thread](https://github.com/pratherbytecraft/discrub/issues/14). The first report came from someone who had used the tool for years without a problem.

## Are DiscordChatExporter and Discrub safe?

As programs, yes, as far as anyone can check: their code is public and both are widely used. The risk comes from somewhere else. They read Discord with your account, which the rules forbid, and both have received reports of sanctions. The same goes for Vespry and for every other tool that works this way.

One case is different: a bot that the server's owners have invited, used with DiscordChatExporter. Discord allows bots to read the channels they can see. It does not work for your direct messages.

## What nobody knows

Discord has not explained what triggers a sanction. Nobody outside can give you a percentage, and a tool that says it is "safe" or "undetectable" is guessing.

A likely signal is a request that does not look like the Discord client: sent from another program, without its headers and cookies, quickly and in parallel. That is a deduction from the reports. It is not a statement from Discord.

## What lowers the risk

- **Export less.** Pick the channels and dates you need.
- **Go slowly.** One channel at a time, with pauses.
- **Stop when Discord refuses.** If you are logged out or asked to verify your account, leave it alone for a few days.
- **Do not paste your token into a program or a website.** Whoever has it has your account.
- **Do not use a second account** to get around a sanction.

## What Vespry does about it

Vespry sends its requests from your open Discord tab, with the client's own headers. By default it waits 1.5 to 3.5 seconds between reads, works on one channel at a time and takes a break of about ten minutes every 40 to 50 minutes. At the first refusal or verification page it stops and tells you.

This lowers the risk. It does not remove it, and Vespry asks you to accept that before your first export.

## The option without risk

In Discord, open **Settings**, then **Data & Privacy**, then **Request Data**. Discord sends you a file with the messages you wrote. It leaves out everyone else's replies, and attachments come as links. If that is enough for you, use it.
