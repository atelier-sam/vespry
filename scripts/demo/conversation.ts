/**
 * La conversation de démonstration, partagée par le site, le .zip d'exemple et
 * les captures du panneau. Un petit studio inventé y fabrique un jeu : chaque
 * message montre une chose que Vespry sauvegarde. Aucun compte réel.
 */
import type { RawAttachment, RawChannel, RawGuild, RawMessage, RawReaction, RawUser } from '../../src/engine/types';
import voice from './media/voice.json';

export const GUILD_ID = '1100000000000000001';
const CHANNEL = '1100000000000000102';
const THREAD = '1100000000000000190';
const CDN = 'https://cdn.discordapp.com';

const user = (n: number, name: string, avatar: string, bot = false): RawUser => ({
  id: `11000000000000002${String(n).padStart(2, '0')}`, username: name.toLowerCase().replace(/\W/g, ''), global_name: name, discriminator: '0', avatar, bot,
});
export const SORA = user(1, 'Sora', 'sora');
export const KITSUNE = user(2, 'Kitsune', 'kitsune');
export const TANUKI = user(3, 'Tanuki', 'tanuki');
export const NAMI = user(4, 'Nami', 'nami');
const HIBOU = user(5, 'Hibou CI', 'hibou', true);

const EMOJI = { renard: '1100000000000000301', lanterne: '1100000000000000302', hibou: '1100000000000000303' };
const STICKER = '1100000000000000401';

/** Serveurs de la colonne de gauche. `icon` désigne un dessin de media/. */
export const GUILDS: RawGuild[] = [
  { id: GUILD_ID, name: 'Studio Kitsune', icon: 'kitsune' },
  { id: '1100000000000000002', name: 'Night Owls', icon: 'hibou' },
  { id: '1100000000000000003', name: 'Pixel Garden', icon: 'fleur' },
  { id: '1100000000000000004', name: 'Retro Club', icon: 'manette' },
  { id: '1100000000000000005', name: 'Open Lab', icon: 'fiole' },
  { id: '1100000000000000006', name: 'Summit', icon: 'sommet' },
];

/** Fichiers servis à la place des adresses de Discord : adresse → fichier de media/. */
export const MEDIA: Record<string, string> = {
  ...Object.fromEntries(GUILDS.map((g) => [`${CDN}/icons/${g.id}/${g.icon}.png`, `server-${g.icon}.png`])),
  ...Object.fromEntries([SORA, KITSUNE, TANUKI, NAMI, HIBOU].map((u) => [`${CDN}/avatars/${u.id}/${u.avatar}.png`, `avatar-${u.avatar}.png`])),
  [`${CDN}/emojis/${EMOJI.renard}.png`]: 'emoji-kitsune.png',
  [`${CDN}/emojis/${EMOJI.lanterne}.png`]: 'emoji-lanterne.png',
  [`${CDN}/emojis/${EMOJI.hibou}.png`]: 'emoji-hibou.png',
  [`https://media.discordapp.net/stickers/${STICKER}.png`]: 'sticker.png',
};

const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', mp4: 'video/mp4', ogg: 'audio/ogg', md: 'text/markdown' };
const MD = 'playtest-notes.md';

export interface Demo { channel: RawChannel; messages: RawMessage[]; thread: RawChannel; threadMessages: RawMessage[]; notes: string }

export function demo(fr: boolean): Demo {
  const tr = (a: string, b: string): string => (fr ? a : b);
  let n = 500;
  const file = (media: string, filename: string, size: number, extra: Partial<RawAttachment> = {}): RawAttachment => {
    n += 1;
    const url = `${CDN}/attachments/${CHANNEL}/1100000000000000${n}/${filename}`;
    MEDIA[url] = media;
    return { id: `1100000000000000${n}`, filename, size, url, proxy_url: url, content_type: TYPES[filename.split('.').pop() ?? ''] ?? 'application/octet-stream', ...extra };
  };
  const re = (name: string, count: number): RawReaction => {
    const id = EMOJI[name as keyof typeof EMOJI];
    return { count, emoji: id ? { id, name } : { id: null, name } };
  };
  const msg = (id: number, author: RawUser, at: string, content: string, o: Partial<RawMessage> = {}): RawMessage => ({
    id: `110000000000000${1000 + id}`, type: 0, channel_id: CHANNEL, author, content, timestamp: `2026-05-${at}:00Z`, attachments: [], embeds: [], ...o,
  });
  const reply = (to: RawMessage): Partial<RawMessage> => ({
    type: 19, message_reference: { type: 0, message_id: to.id, channel_id: CHANNEL, guild_id: GUILD_ID }, referenced_message: to,
  });

  const channel: RawChannel = { id: CHANNEL, type: 0, name: tr('croquis', 'sketches'), guild_id: GUILD_ID };
  const thread: RawChannel = { id: THREAD, type: 11, name: tr('Retours du playtest', 'Playtest feedback'), parent_id: CHANNEL, guild_id: GUILD_ID, message_count: 3 };

  const first = msg(1, SORA, '19T16:02', tr('Première image du **niveau de la forêt** 🌙', 'First picture of the **forest level** 🌙'), {
    attachments: [file('forest.png', tr('foret.png', 'forest.png'), 14_561, { width: 1280, height: 720 })],
    reactions: [re('renard', 4), re('🔥', 3)],
  });
  const track = msg(5, TANUKI, '19T16:31', '', {
    attachments: [file('voice-message.ogg', 'voice-message.ogg', 68_205, voice)],
    reactions: [re('🎧', 2)], flags: 8192,
  });
  const messages: RawMessage[] = [
    first,
    msg(2, KITSUNE, '19T16:05', tr('Trop beau ! La lanterne <:lanterne:1100000000000000302> pourrait éclairer un peu plus loin.', 'Love it! The lantern <:lanterne:1100000000000000302> could reach a little further.'), reply(first)),
    msg(3, NAMI, '19T16:12', tr('Pour les animations, je pars de cette photo. C’est exactement lui un lundi matin.', 'I’m starting from this photo for the animations. This is him on a Monday morning.'), {
      attachments: [file('reference.jpg', 'reference.jpg', 61_000, { width: 900, height: 833 })], reactions: [re('😂', 5)],
    }),
    msg(4, KITSUNE, '19T16:13', '', { sticker_items: [{ id: STICKER, name: tr('En route', 'Off we go'), format_type: 1 }] }),
    track,
    msg(6, SORA, '19T16:33', tr('Je l’ai déjà dans la tête <:renard:1100000000000000301>', 'It’s already stuck in my head <:renard:1100000000000000301>'), reply(track)),
    msg(7, TANUKI, '20T08:10', `${tr('<@1100000000000000202> la marche tourne sur quatre images :', '<@1100000000000000202> the walk runs on four frames:')}\n\`\`\`js\nconst frame = Math.floor(time / 166) % 4;\nfox.draw(WALK[frame], x, y);\n\`\`\``, {
      mentions: [KITSUNE], edited_timestamp: '2026-05-20T08:12:00Z', attachments: [file('walk.mp4', tr('marche.mp4', 'walk.mp4'), 260_172, { width: 720, height: 408 })],
    }),
    msg(8, NAMI, '20T08:20', '', {
      message_reference: { type: 1, message_id: '1100000000000000901', channel_id: '1100000000000000103', guild_id: GUILD_ID },
      message_snapshots: [{ message: { type: 0, timestamp: '2026-05-18T14:40:00Z', content: tr('La palette définitive, huit couleurs et pas une de plus.', 'The final palette, eight colours and not one more.'),
        attachments: [file('palette.png', 'palette.png', 3_039, { width: 960, height: 450 })], embeds: [] } }],
    }),
    msg(9, KITSUNE, '20T09:00', '', {
      poll: {
        question: { text: tr('On l’appelle comment, ce jeu ?', 'What do we call this game?') },
        answers: [[tr('Lanterne', 'Lantern'), '🏮'], [tr('Nuit blanche', 'Up All Night'), '🌙'], ['Kitsunebi', '🦊']].map(([text, name], i) => ({ answer_id: i + 1, poll_media: { text: text ?? '', emoji: { name: name ?? '' } } })),
        results: { is_finalized: true, answer_counts: [{ id: 1, count: 9 }, { id: 2, count: 3 }, { id: 3, count: 6 }] },
      },
    }),
    msg(10, HIBOU, '20T09:30', '', {
      embeds: [{
        title: tr('Version 0.3 prête à tester', 'Build 0.3 is ready to test'), description: tr('Le village sous la neige est jouable.', 'The snowy village is playable.'), color: 0x58a6e8,
        author: { name: tr('Fabrique', 'Build server') }, fields: [{ name: tr('Durée', 'Time'), value: '2 min 14', inline: true }, { name: 'Tests', value: '86 / 86', inline: true }],
        image: { url: `${CDN}/attachments/${CHANNEL}/village.png`, width: 960, height: 540 }, footer: { text: 'main · 4f2c1a9' },
      }],
      reactions: [re('hibou', 4), re('✅', 2)],
    }),
    msg(11, SORA, '20T10:15', tr('On a fait jouer six personnes. Ne lisez pas si vous voulez la surprise : ||c’est le renard qui garde la forêt||', 'Six people have played it. Don’t read this if you want the surprise: ||the fox is the one guarding the forest||'), {
      pinned: true, thread, attachments: [file(MD, tr('notes-playtest.md', MD), 190)],
    }),
  ];
  MEDIA[`${CDN}/attachments/${CHANNEL}/village.png`] = 'village.png';

  const inThread = (id: number, author: RawUser, at: string, content: string, o: Partial<RawMessage> = {}): RawMessage => ({ ...msg(id, author, at, content, o), channel_id: THREAD });
  const threadMessages = [
    inThread(21, SORA, '20T10:20', tr('Cinq sur six ont fini le niveau. Tout le monde a cherché la lanterne au début.', 'Five out of six finished the level. Everyone looked for the lantern at the start.')),
    inThread(22, TANUKI, '20T10:24', tr('Je la pose sur le chemin, alors.', 'I’ll put it on the path, then.'), { reactions: [re('lanterne', 3)] }),
    inThread(23, KITSUNE, '20T10:31', tr('Et on garde la musique, deux personnes l’ont sifflée en partant 🎶', 'And the music stays, two people were whistling it on their way out 🎶')),
  ];
  const notes = tr(
    '# Playtest du 20 mai\n\nSix personnes, douze minutes chacune.\n\n- 5 sur 6 finissent le niveau\n- la lanterne se voit trop tard\n- le saut au-dessus du ruisseau est trop court\n- la musique plaît\n',
    '# Playtest, 20 May\n\nSix people, twelve minutes each.\n\n- 5 out of 6 finish the level\n- the lantern is noticed too late\n- the jump over the stream is too short\n- people like the music\n',
  );
  return { channel, messages, thread, threadMessages, notes };
}
