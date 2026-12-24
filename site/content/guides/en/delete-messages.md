---
id: delete-messages
slug: delete-discord-messages
group: 0
nav: Delete your messages
navline: In bulk, by date or word
title: How to delete your Discord messages in bulk
desc: Delete, rewrite or un-react your own Discord messages in a server or a DM, filtered by date, word, attachment or link, with a copy saved first.
seo: How to Delete Discord Messages in Bulk
updated: 2026-12-24
published: 2026-12-24
next: [ban, export-dms, export-channel]
---
Discord deletes one message at a time. Vespry can do it for a whole server, a few channels or your direct messages, on your own messages only.

## Delete your messages

1. [Install Vespry](@install), open `discord.com` in the browser and sign in.
2. Click the **Vespry** button, then the **Cleanup** tab.
3. Pick a server or the envelope for your DMs, and tick the channels. Ticking the whole server includes its threads; a channel ticked on its own does not.
4. Set the filters if you want to keep some of it: date range, a word, only messages with an attachment or a link. Pinned messages are kept by default.
5. Click **Find my messages**. Nothing is changed at this stage.
6. Check the filters shown, the preview (20 messages at most, the newest and the oldest) and the count, click **Delete**, and type the word to confirm.

## Keep a copy

The box "Make me a copy first" is ticked by default. Vespry exports the channels where it found messages to a .zip, and deletes nothing until that file is saved, or if a message or an attachment is missing from it. Keep the **Cleanup** tab open during the copy: if you close it, the deletion does not start.

The copy does not guarantee emojis, stickers or link thumbnails. It is not offered for reactions. What is deleted on Discord does not come back.

## Rewrite or remove reactions

The same tab replaces the text of your messages with another one (Discord then marks them as edited), or removes the reactions you added. Removing reactions takes much longer, because every message of the channel has to be read. Super reactions stay.

## It is slow, on purpose

At the default pace Vespry deletes one message every 3 to 6 seconds and takes breaks. A thousand messages take one to two hours. A Discord tab has to stay open. On Firefox, keep the Vespry panel open too, even during a long break. If the browser closes, you resume where it stopped.

A message that Discord refuses to delete is counted, and the others go on. Everything stops if Discord blocks the account.

## The risk

Deleting in bulk from a user account goes against Discord's terms, and it is what Discord watches most closely. Going slowly lowers the risk without removing it. [What we know about bans](@ban).

The search relies on Discord's own index. It can miss messages, mostly in a very recent or unreadable channel. Vespry says so when Discord reports it, which is not always. Search again when it is done if it matters.
