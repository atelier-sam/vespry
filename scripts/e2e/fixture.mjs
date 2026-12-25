import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

export const guild = { id: '1100000000000000001', name: 'Étude 🐾 / v1.2. ' };
export const user = { id: '1100000000000000002', username: 'Compte fictif' };
export const channel = { id: '1100000000000000003', type: 0, name: 'étage / croquis.v2 🐾', guild_id: guild.id };
export const thread = { id: '1100000000000000004', type: 11, name: 'fil / révision.2', parent_id: channel.id, guild_id: guild.id };
export const dm = { id: '1100000000000000005', type: 1, recipients: [{ id: '1100000000000000006', username: 'Émile / N. 🐾' }] };
export const group = { id: '1100000000000000007', type: 3, name: 'Groupe 🐾 / v2.', recipients: dm.recipients };
export const token = `${Buffer.from(user.id).toString('base64url')}.fixture.${'x'.repeat(40)}`;
export const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a530AAAAASUVORK5CYII=', 'base64');
const emojiId = '1100000000000000008';
export const discord = 'https://discord.com';
export const cdnHosts = ['cdn.discordapp.com', 'media.discordapp.net'];

export const discordPage = '<!doctype html><title>Discord fictif</title>';
export const formats = { html: 'HTML', json: 'JSON', csv: 'CSV', xlsx: 'Excel', txt: 'Text', media: 'Media only' };

export const content = (n) => `Message ${n} — café, "citation" <:fixture:${emojiId}>`;

export async function eventually(fn, label, timeout = 15_000) {
  const end = Date.now() + timeout;
  do {
    const value = await fn();
    if (value) return value;
    await sleep(50);
  } while (Date.now() < end);
  throw new Error(`Délai dépassé : ${label}`);
}

/**
 * Salon à nettoyer : 24 messages du compte, rendus par la recherche, et cinq plus récents dans
 * l'historique dont un d'une autre personne (n° 29) et un épinglé (n° 28). `deleted` reçoit les numéros
 * effacés, dans l'ordre. `handle` rend `undefined` pour les routes que le faux Discord commun sert déjà.
 */
export function cleanupWorld() {
  const base = 310000000000000100n;
  const make = (n, author, extra = {}) => ({
    id: String(base + BigInt(n)), channel_id: channel.id, guild_id: guild.id, type: 0,
    timestamp: new Date(Date.UTC(2026, 9, n, 18, 30)).toISOString(), author: { ...author, avatar: null },
    content: `Message ${n}`, attachments: [], embeds: [], mentions: [], mention_roles: [], pinned: false, ...extra,
  });
  const mine = Array.from({ length: 24 }, (_, i) => make(24 - i, user, { hit: true }));
  const other = { id: '1100000000000000099', username: 'Camille' };
  const recent = [make(30, user), make(29, other), make(28, user, { pinned: true }), make(27, user), make(26, user)];
  const deleted = [];
  const left = (list) => list.filter((m) => !deleted.includes(Number(BigInt(m.id) - base)));
  return {
    deleted,
    firstDeleteAt: null,
    handle(url, method) {
      const path = url.pathname.replace(/^\/api\/v\d+/, '');
      if (path.endsWith('/messages/search')) {
        const hits = left(mine);
        const offset = Number(url.searchParams.get('offset') ?? 0);
        return { json: { total_results: hits.length, messages: hits.slice(offset, offset + 25).map((m) => [m]) } };
      }
      const route = /^\/channels\/\d+\/messages(?:\/(\d+))?$/.exec(path);
      if (!route) return undefined;
      if (method === 'DELETE') {
        this.firstDeleteAt ??= Date.now();
        deleted.push(Number(BigInt(route[1]) - base));
        return { status: 204 };
      }
      const before = url.searchParams.get('before');
      return { json: left([...recent, ...mine]).filter((m) => !before || BigInt(m.id) < BigInt(before)).slice(0, 100) };
    },
  };
}

/**
 * Serveur Discord qui change pendant le test (sauvegarde automatique) : `fresh` reçoit des messages postés maintenant,
 * `channels` remplace la liste des salons, `gone` fait disparaître le serveur.
 */
export function movingWorld() {
  return {
    fresh: [], channels: undefined, gone: false,
    post(channelId, text) {
      const ms = Date.now();
      this.fresh.unshift({
        id: String((BigInt(ms) - 1420070400000n) << 22n), channel_id: channelId, guild_id: guild.id,
        timestamp: new Date(ms).toISOString(), type: 0, author: { ...user, avatar: null }, content: text,
        attachments: [], embeds: [], mentions: [], mention_roles: [], pinned: false,
      });
    },
  };
}

export function discordApi({ world, size = 4, video = false, extraMedia = 0, extraChannels = [], beforeMessages, api, unexpected }) {
  const messages = (id) => Array.from({ length: size }, (_, i) => {
    const n = size - i;
    const author = n % 3;
    return {
      id: String(310000000000000000n + BigInt(n)), channel_id: id,
      guild_id: [dm.id, group.id].includes(id) ? undefined : guild.id,
      timestamp: new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString(),
      type: 0, author: {
        id: String(320000000000000000n + BigInt(author)),
        username: `Auteur ${author}`, avatar: `image${author}`,
      },
      content: content(n), attachments: n === size ? [{
        id: '1100000000000000009', filename: video ? 'video.mp4' : 'preuve.png', size: video ? 9216 : png.length,
        content_type: video ? 'video/mp4' : 'image/png',
        url: 'https://cdn.discordapp.com/attachments/fixture/' + (video ? 'video.mp4' : 'preuve.png'),
      }] : [],
      // Deux hôtes pour que la limite HTTP/1.1 par origine de Chromium
      // ne masque pas un septième téléchargement simultané du moteur.
      embeds: n === size ? Array.from({ length: extraMedia }, (_, i) => ({
        image: { url: `https://${cdnHosts[i % 2]}/attachments/fixture/extra-${i}.png` },
      })) : [], mentions: [], mention_roles: [], pinned: false,
      ...(id === channel.id && extraChannels.includes(thread) && n === size ? { thread } : {}),
    };
  });

  return async (url, method, authorization) => {
    const path = url.pathname.replace(/^\/api\/v\d+/, '');
    if (path === '/fixture') return { json: {} };
    api.push(path + url.search);
    assert.equal(method, 'GET');
    assert.equal(authorization, token);
    let response;
    const match = /^\/channels\/([^/]+)\/messages$/.exec(path);
    if (match) {
      response = await beforeMessages?.(url, match[1]);
      if (response === undefined) {
        const before = url.searchParams.get('before');
        const fresh = world?.fresh.filter((m) => m.channel_id === match[1]) ?? [];
        response = { json: [...fresh, ...messages(match[1])].filter((m) => !before || BigInt(m.id) < BigInt(before)).slice(0, 100) };
      }
    } else if (path === '/users/@me') response = { json: user };
    else if (path === '/users/@me/guilds') response = { json: [guild] };
    else if (path === '/users/@me/channels') response = { json: [dm, group] };
    else if (path === `/guilds/${guild.id}/channels`) {
      response = world?.gone
        ? { status: 404, json: { code: 10004, message: 'Unknown Guild' } }
        : { json: world?.channels ?? [channel, ...extraChannels.filter((c) => c !== thread)] };
    }
    else if (path === `/guilds/${guild.id}/emojis`) response = { json: [{ id: '1200000000000000001', name: 'chouette', animated: false }] };
    else if (path === `/guilds/${guild.id}/stickers`) response = { json: [{ id: '1200000000000000002', name: 'hibou', format_type: 1 }] };
    else if (path.endsWith('/messages/search')) response = { json: { total_results: size } };
    else if (path.endsWith('/threads/search')) response = { json: { threads: [], has_more: false, total_results: 0 } };
    else {
      unexpected.push(path);
      response = { status: 501, json: { message: 'Route absente du banc' } };
    }
    return response;
  };
}
