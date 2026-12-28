/**
 * Extraction des médias d'un message Discord.
 *
 * Par défaut on récupère TOUT ce que Discord expose : images, vidéos, audio,
 * fichiers. La `MediaSelection` de l'export permet de filtrer par type.
 *
 * En plus des médias filtrables, on collecte TOUJOURS (indépendamment de la
 * sélection) les emojis custom — présents dans le `content` (`<:nom:id>` /
 * `<a:nom:id>`) et dans les réactions — ainsi que l'avatar de l'auteur.
 * Ces assets relèvent de l'identité du message, pas du choix de médias.
 */
import type { AssetKind, MediaSelection } from './checkpoint-types';
import { componentMediaUrls, snapshotsOf } from './message-parts';
import type { RawMessage } from './types';

const IMAGE_EXTS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'heic', 'heif',
  'tiff', 'tif', 'svg', 'apng', 'avif', 'ico',
]);
const VIDEO_EXTS = new Set([
  'mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v', 'flv', 'wmv', 'mpeg', 'mpg',
]);
const AUDIO_EXTS = new Set([
  'mp3', 'wav', 'ogg', 'oga', 'm4a', 'flac', 'opus', 'aac', 'wma',
]);

export interface AssetDescriptor {
  /** Clé unique stable (id d'attachment, ou hash d'URL pour les embeds). */
  assetId: string;
  url: string;
  /** Adresse où lire le fichier quand `url` (son identité dans l'export) pointe un site tiers. */
  source?: string;
  kind: AssetKind;
  filename: string;
}

/**
 * Un aperçu de lien pointe le site d'origine, que l'extension n'a pas le droit
 * de lire (ni permission, ni CORS). Le relais de Discord, lui, l'autorise à
 * tous : on passe par lui, sans demander de permission supplémentaire.
 */
function viaDiscord(proxyUrl: string | undefined): { source?: string } {
  return proxyUrl && /^https:\/\/images-ext-\d+\.discordapp\.net\//.test(proxyUrl) ? { source: proxyUrl } : {};
}

function extOf(s: string): string {
  const m = /\.([A-Za-z0-9]{1,6})(?:$|\?)/.exec(s);
  return m?.[1]?.toLowerCase() ?? '';
}

/** Classe une extension de fichier en type de média. */
export function classifyExt(ext: string): AssetKind {
  if (IMAGE_EXTS.has(ext)) return 'image';
  if (VIDEO_EXTS.has(ext)) return 'video';
  if (AUDIO_EXTS.has(ext)) return 'audio';
  return 'file';
}

/**
 * Médias filtrables par la sélection. `emoji` et `avatar` n'y figurent pas :
 * ils sont toujours récupérés (identité du message, indépendante du choix
 * de médias).
 */
const SELECTION_KEY: Partial<Record<AssetKind, Exclude<keyof MediaSelection, 'server'>>> = {
  image: 'images',
  video: 'videos',
  audio: 'audio',
  file: 'files',
};

/**
 * Discord renouvelle la signature d'une pièce jointe sans changer son chemin.
 * Après reprise, le message peut donc porter la nouvelle URL alors que le
 * blob déjà téléchargé était associé à l'ancienne.
 */
export function attachmentUrlKey(url: string): string {
  if (!/^https:\/\/(?:cdn\.discordapp\.com|media\.discordapp\.net)\/(?:attachments|ephemeral-attachments)\//.test(url)) {
    return url;
  }
  const parsed = new URL(url);
  for (const key of ['ex', 'is', 'hm']) parsed.searchParams.delete(key);
  // Un alias ne doit jamais occuper la clé d'une URL exacte sans signature.
  return 'alias:' + parsed.href;
}

export function localAssetPath(urlToPath: ReadonlyMap<string, string>, url: string): string | undefined {
  return urlToPath.get(url) ?? urlToPath.get(attachmentUrlKey(url));
}

/** Hash court et stable d'une URL (pour les médias d'embed sans id). */
export function hashUrl(url: string): string {
  let h = 5381;
  for (let i = 0; i < url.length; i += 1) {
    h = ((h << 5) + h + url.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(36);
}

/** Vrai si ce type de média est demandé. `emoji`/`avatar` : toujours pris. */
function wanted(kind: AssetKind, sel: MediaSelection): boolean {
  const key = SELECTION_KEY[kind];
  return key ? sel[key] : true;
}

/** Motif d'emoji custom dans le contenu : `<:nom:id>` / `<a:nom:id>`. */
const CUSTOM_EMOJI_RE = /<(a?):(\w+):(\d+)>/g;

/** Assainit un nom d'emoji pour un nom de fichier (non-`\w` → `_`). */
function sanitizeName(name: string): string {
  return name.replace(/\W/g, '_');
}

/**
 * Construit le descripteur d'un emoji custom Discord.
 * URL CDN : `/emojis/{id}.{gif|png}` selon `animated`.
 */
function emojiAsset(id: string, name: string, animated: boolean): AssetDescriptor {
  const ext = animated ? 'gif' : 'png';
  return {
    assetId: `emoji_${id}`,
    url: `https://cdn.discordapp.com/emojis/${id}.${ext}`,
    kind: 'emoji',
    filename: `emoji_${sanitizeName(name)}_${id}.${ext}`,
  };
}

/**
 * Emoji de la collection du serveur. Identifiant distinct de celui d'un emoji
 * vu dans un message : la collection doit être complète dans son dossier.
 */
export function serverEmojiAsset(id: string, name: string, animated: boolean): AssetDescriptor {
  const ext = animated ? 'gif' : 'png';
  return {
    assetId: `server_emoji_${id}`,
    url: `https://cdn.discordapp.com/emojis/${id}.${ext}`,
    kind: 'emoji',
    filename: `${sanitizeName(name)}_${id}.${ext}`,
  };
}

/** Sticker du serveur. Un sticker Lottie (format 3) est un JSON d'animation. */
export function serverStickerAsset(id: string, name: string, formatType: number): AssetDescriptor {
  const ext = formatType === 3 ? 'json' : formatType === 4 ? 'gif' : 'png';
  const host = formatType === 3 ? 'cdn.discordapp.com' : 'media.discordapp.net';
  return {
    assetId: `server_sticker_${id}`,
    url: `https://${host}/stickers/${id}.${ext}`,
    kind: 'image',
    filename: `${sanitizeName(name)}_${id}.${ext}`,
  };
}

/**
 * Collecte les médias d'un message selon la sélection. Couvre les pièces
 * jointes, les médias d'embed (thumbnail / image / video), les stickers,
 * les emojis custom (contenu + réactions) et l'avatar de l'auteur.
 * Dédupliqué par `assetId`.
 */
export function collectAssets(
  message: RawMessage,
  sel: MediaSelection,
  /** « Médias seuls » : ni visages, ni emojis, ni icônes d'embed. Seulement ce qui a été posté. */
  postedOnly = false,
): AssetDescriptor[] {
  const out = new Map<string, AssetDescriptor>();
  const add = (d: AssetDescriptor): void => {
    if (wanted(d.kind, sel)) out.set(d.assetId, d);
  };

  for (const att of message.attachments) {
    const ext = extOf(att.filename) || extOf(att.url);
    add({
      assetId: att.id,
      url: att.url,
      kind: classifyExt(ext),
      filename: att.filename || `${att.id}.${ext || 'bin'}`,
    });
  }

  for (const embed of message.embeds) {
    for (const node of [embed.thumbnail, embed.image]) {
      if (!node?.url) continue;
      const ext = extOf(node.url);
      const id = hashUrl(node.url);
      add({ assetId: id, url: node.url, ...viaDiscord(node.proxy_url), kind: 'image', filename: `embed_${id}.${ext || 'png'}` });
    }
    if (embed.video?.url) {
      const ext = extOf(embed.video.url);
      const id = hashUrl(embed.video.url);
      add({ assetId: id, url: embed.video.url, ...viaDiscord(embed.video.proxy_url), kind: 'video', filename: `embed_${id}.${ext || 'mp4'}` });
    }
    if (embed.audio?.url) {
      const ext = extOf(embed.audio.url);
      const id = hashUrl(embed.audio.url);
      add({ assetId: id, url: embed.audio.url, kind: 'audio', filename: `embed_${id}.${ext || 'mp3'}` });
    }
    // Icônes d'embed : auteur + pied de page (présentes sur les embeds de bots).
    for (const icon of postedOnly ? [] : [embed.author?.icon_url, embed.footer?.icon_url]) {
      if (!icon) continue;
      const ext = extOf(icon);
      const id = hashUrl(icon);
      add({ assetId: id, url: icon, kind: 'image', filename: `embed_${id}.${ext || 'png'}` });
    }
  }

  // Composants V2 : galeries, vignettes et fichiers n'ont pas d'identifiant.
  for (const url of componentMediaUrls(message.components)) {
    const ext = extOf(url);
    const id = hashUrl(url);
    const name = /\/([^/?#]+)(?:[?#]|$)/.exec(url.replace(/^https?:\/\/[^/]+/, ''))?.[1];
    add({ assetId: id, url, kind: classifyExt(ext), filename: name ?? `media_${id}.${ext || 'bin'}` });
  }

  for (const sticker of message.sticker_items ?? []) {
    // format_type : 1 PNG · 2 APNG · 3 LOTTIE · 4 GIF. On prend les rasterisables.
    const ext = sticker.format_type === 4 ? 'gif' : 'png';
    if (sticker.format_type === 3) continue; // Lottie (vectoriel) : ignoré
    add({
      assetId: `sticker_${sticker.id}`,
      url: `https://media.discordapp.net/stickers/${sticker.id}.${ext}`,
      kind: 'image',
      filename: `sticker_${sticker.id}.${ext}`,
    });
  }

  if (postedOnly) return [...out.values()];

  // Emojis custom du contenu : `<:nom:id>` (statique) / `<a:nom:id>` (animé).
  for (const m of message.content.matchAll(CUSTOM_EMOJI_RE)) {
    const animated = m[1] === 'a';
    const name = m[2] ?? '';
    const id = m[3] ?? '';
    add(emojiAsset(id, name, animated));
  }

  // Emojis custom des réactions : tout `emoji` avec un `id` non null.
  for (const reaction of message.reactions ?? []) {
    const { id, name } = reaction.emoji;
    if (id === null) continue; // emoji Unicode standard : pas de CDN
    add(emojiAsset(id, name ?? '', reaction.emoji.animated ?? false));
  }

  // Avatar de l'auteur (ignoré si avatar par défaut, donc hash absent).
  const { author } = message;
  if (author.avatar) {
    const ext = author.avatar.startsWith('a_') ? 'gif' : 'png';
    add({
      assetId: `avatar_${author.id}`,
      url: `https://cdn.discordapp.com/avatars/${author.id}/${author.avatar}.${ext}`,
      kind: 'avatar',
      filename: `avatar_${author.id}.${ext}`,
    });
  }

  // Messages transférés : leurs médias sont aussi ceux de l'export.
  for (const snapshot of snapshotsOf(message)) {
    for (const d of collectAssets(snapshot, sel)) out.set(d.assetId, d);
  }

  return [...out.values()];
}
