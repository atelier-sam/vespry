---
id: resume
slug: resume-discord-export
group: 0
nav: Resume a stopped export
navline: After a crash or a closed tab
title: Resume a Discord export that crashed
desc: A long Discord export stopped halfway. Why most tools start from zero, how Vespry carries on from the last saved batch, and how to prepare a large export.
seo: Resume a Discord Export That Crashed
updated: 2026-12-15
published: 2026-12-15
next: [backup, alternative, export-channel]
---
A large channel takes hours to export. In that time a laptop goes to sleep, a browser updates itself or the Wi-Fi drops. With many tools, the export is lost and you start from the first message.

## What Vespry does

Vespry writes every batch of messages to the browser's storage as soon as it arrives. The `.zip` is built at the end, from what is on disk. When something stops the export, the batches already read stay where they are.

- **You closed the Discord tab.** The export pauses. It carries on when Discord is open again.
- **The browser crashed or the computer restarted.** Open the browser, open Discord, and the export carries on from the last saved batch.
- **Discord refused a request.** Vespry stops everything and tells you why. It will not start again by itself: you decide, with the **Resume** button.

That last case is different on purpose. Trying again and again after a refusal is a good way to attract attention to your account. [More about bans](@ban).

## Prepare a very large export

- Export a few channels at a time. You get usable files sooner.
- Choose **Split large channels** for anything above 25,000 messages. A single HTML page with 200,000 messages is slow to open in any browser.
- Leave out the videos if you do not need them. They take most of the time and the space.
- Check your free disk space. The media are stored once in the browser and once in the `.zip` until you delete the export from the history.
- Do not uninstall Vespry or clear the browser's data during an export. The saved batches would go too.

## With DiscordChatExporter

It has no resume. The usual way around is to split the work yourself: one run per channel, or one run per date range with `--after` and `--before`. If one run fails, you only repeat that one. It also has a partition option for large channels.
