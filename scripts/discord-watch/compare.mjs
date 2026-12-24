/**
 * Veille Discord — comparaison pure (aucun réseau, testée par compare.test.mjs).
 *
 * `known.json` décrit l'état de Discord que Vespry sait traiter. Chaque écart
 * a un identifiant STABLE : c'est lui qui évite d'ouvrir deux fois le même
 * ticket, même quand le premier a été fermé.
 *
 * Deux niveaux : `break` (une chose dont Vespry dépend a disparu ou changé) et
 * `new` (Discord ajoute une chose que Vespry n'affiche pas encore).
 */

/** Énumérations dont une nouvelle valeur peut arriver dans un message exporté. */
const ENUMS = ['MessageType', 'ChannelTypes', 'MessageComponentTypes', 'StickerFormatTypes', 'MessageReferenceType', 'EmojiLayoutTypes', 'PollLayoutTypes'];

/** Objets lus par le moteur d'export. */
const SCHEMAS = [
  'MessageResponse', 'MessageSnapshotResponse', 'MinimalContentMessageResponse', 'MessageReferenceResponse',
  'MessageAttachmentResponse', 'MessageEmbedResponse', 'MessageReactionResponse', 'MessageStickerItemResponse',
  'PollResponse', 'GuildChannelResponse', 'ThreadResponse',
  'ActionRowComponentResponse', 'ContainerComponentResponse', 'FileComponentResponse', 'MediaGalleryComponentResponse',
  'SectionComponentResponse', 'SeparatorComponentResponse', 'TextDisplayComponentResponse', 'ThumbnailComponentResponse',
];

/** Discord décrit beaucoup de réglages de salon : seuls ces champs servent à Vespry (`RawChannel`). */
const CHANNEL_FIELDS = new Set(['id', 'type', 'name', 'topic', 'parent_id', 'position', 'guild_id', 'message_count', 'last_message_id']);
const ONLY = { GuildChannelResponse: CHANNEL_FIELDS, ThreadResponse: CHANNEL_FIELDS };

/** Routes appelées par Vespry (liste blanche de src/engine/transport.ts) et décrites par Discord. */
const ROUTES = [
  'get /users/@me', 'get /users/@me/guilds', 'get /guilds/{guild_id}/channels', 'get /guilds/{guild_id}/messages/search',
  'get /channels/{channel_id}', 'get /channels/{channel_id}/messages', 'get /channels/{channel_id}/threads/search',
  'get /channels/{channel_id}/messages/{message_id}/reactions/{emoji_name}', 'delete /channels/{channel_id}/messages/{message_id}',
  'patch /channels/{channel_id}/messages/{message_id}',
  'delete /channels/{channel_id}/messages/{message_id}/reactions/{emoji_name}/@me',
];

/**
 * Ce que src/content/rest-bridge.ts cherche dans le client web de Discord.
 * Les noms minifiés changent à chaque version : seule la structure est testée.
 */
export const CLIENT_MARKS = [
  { id: 'webpack-global', what: 'the `webpackChunkdiscord_app` registry', test: /webpackChunkdiscord_app/ },
  { id: 'rest-module', what: 'the HTTP module shape `{get,post,put,patch,del}`', test: /\{get:[\w$]+,post:[\w$]+,put:[\w$]+,patch:[\w$]+,del:[\w$]+\}/ },
  { id: 'rest-source-mark', what: 'the `oldFormErrors` option read by the HTTP module', test: /\.oldFormErrors&&/ },
  { id: 'header-super-properties', what: 'the `X-Super-Properties` header', test: /"X-Super-Properties"/ },
  { id: 'header-authorization', what: 'the `Authorization` header', test: /"Authorization"/ },
  { id: 'route-messages', what: 'the `/channels/{id}/messages` route', test: /`\/channels\/\$\{[\w$]+\}\/messages`/ },
  { id: 'route-dms', what: 'the `/users/@me/channels` route', test: /\/users\/@me\/channels/ },
  { id: 'route-threads-search', what: 'the `/channels/{id}/threads/search` route', test: /\/channels\/\$\{[\w$]+\}\/threads\/search/ },
];

/** Type d'un champ, sans le détail (`null` ignoré) : « string », « array », « object|string »… */
function kindOf(spec, node, depth = 0) {
  if (!node || depth > 6) return 'any';
  if (node.$ref) return kindOf(spec, spec.components.schemas[node.$ref.split('/').pop()], depth + 1);
  const union = node.oneOf ?? node.anyOf ?? node.allOf;
  // Une énumération porte à la fois `type` et `oneOf` : le type suffit.
  const kinds = node.type ? [node.type].flat() : (union ?? []).flatMap((n) => kindOf(spec, n, depth + 1).split('|'));
  const set = [...new Set(kinds.filter((k) => k !== 'null'))].sort();
  return set.length ? set.join('|') : 'any';
}

/** Réduit la description officielle (1,2 Mo) à ce que Vespry utilise. */
export function snapshot(spec) {
  const all = spec.components.schemas;
  const enums = {};
  for (const name of ENUMS) {
    const values = (all[name]?.oneOf ?? []).filter((v) => v.const !== undefined);
    if (values.length) enums[name] = Object.fromEntries(values.map((v) => [String(v.const), v.title ?? '']));
  }
  const fields = {};
  for (const name of SCHEMAS) {
    const properties = all[name]?.properties;
    if (properties) fields[name] = Object.fromEntries(Object.keys(properties).filter((k) => !ONLY[name] || ONLY[name].has(k)).sort().map((k) => [k, kindOf(spec, properties[k])]));
  }
  const routes = {};
  for (const route of ROUTES) {
    const [method, path] = route.split(' ');
    const operation = spec.paths[path]?.[method];
    if (operation) routes[route] = operation.deprecated ? 'deprecated' : 'ok';
  }
  return { enums, fields, routes };
}

function diffMap(before, after, describe) {
  const out = [];
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (!(key in before)) out.push(describe(key, 'added', undefined, after[key]));
    else if (!(key in after)) out.push(describe(key, 'removed', before[key], undefined));
    else if (before[key] !== after[key]) out.push(describe(key, 'changed', before[key], after[key]));
  }
  return out.filter(Boolean);
}

/** Écarts entre ce que Vespry connaît et ce que Discord décrit aujourd'hui. */
export function compareSpec(known, current) {
  const changes = [];
  for (const name of Object.keys({ ...known.enums, ...current.enums })) {
    if (known.enums[name] && !current.enums[name]) {
      changes.push({ id: `enum:${name}:gone`, level: 'new', text: `\`${name}\` is no longer in the spec under this name, so it is not watched any more.` });
      continue;
    }
    changes.push(...diffMap(known.enums[name] ?? {}, current.enums[name], (value, how, was, now) => ({
      id: `enum:${name}:${value}:${how}`,
      level: how === 'removed' ? 'break' : 'new',
      text: how === 'added' ? `\`${name}\` has a new value: \`${value}\` (\`${now}\`).`
        : how === 'removed' ? `\`${name}\` lost the value \`${value}\` (\`${was}\`).`
          : `\`${name}\` value \`${value}\` was renamed from \`${was}\` to \`${now}\`.`,
    })));
  }
  for (const name of Object.keys({ ...known.fields, ...current.fields })) {
    if (known.fields[name] && !current.fields[name]) {
      changes.push({ id: `schema:${name}:gone`, level: 'new', text: `\`${name}\` is no longer in the spec under this name, so it is not watched any more.` });
      continue;
    }
    changes.push(...diffMap(known.fields[name] ?? {}, current.fields[name], (field, how, was, now) => ({
      id: `field:${name}.${field}:${how}${how === 'changed' ? `:${now}` : ''}`,
      level: how === 'added' ? 'new' : 'break',
      text: how === 'added' ? `\`${name}\` has a new field: \`${field}\` (${now}).`
        : how === 'removed' ? `\`${name}\` lost the field \`${field}\`.`
          : `\`${name}.${field}\` changed type: ${was} → ${now}.`,
    })));
  }
  changes.push(...diffMap(known.routes, current.routes, (route, how, was, now) => {
    const id = `route:${route}:${how === 'changed' ? now : how}`;
    if (how === 'removed') return { id, level: 'break', text: `The route \`${route}\` left the spec.` };
    if (now === 'deprecated') return { id, level: 'break', text: `The route \`${route}\` is now deprecated.` };
    return null; // route revenue ou rétablie : rien à corriger
  }));
  return changes;
}

/** Marques du client web introuvables dans les textes fournis. */
export function missingMarks(texts, marks = CLIENT_MARKS) {
  return marks.filter((mark) => !texts.some((text) => mark.test.test(text)));
}

export function clientChanges(missing) {
  return missing.map((mark) => ({
    id: `client:${mark.id}`,
    level: 'break',
    text: `Discord's web client no longer contains ${mark.what}. Vespry looks for it in \`src/content/rest-bridge.ts\`.`,
  }));
}

/** Champs signalés par des utilisateurs (option désactivée par défaut) et encore inconnus. */
export function reportChanges(reports, known) {
  const handled = new Set(Object.keys(known.fields.MessageResponse ?? {}));
  return reports
    .filter((r) => /^[a-z][a-z0-9_]{0,63}$/.test(r.field) && !handled.has(r.field))
    .slice(0, 20)
    .map((r) => ({ id: `report:${r.field}`, level: 'new', text: `Users met a message field Vespry does not know: \`${r.field}\`.` }));
}

const MARKER = /<!-- discord-watch: (\S.*?) -->/g;

/** Identifiants déjà écrits dans un ticket, ouvert ou fermé. */
export function knownIds(bodies) {
  return new Set(bodies.flatMap((body) => [...(body ?? '').matchAll(MARKER)].map((m) => m[1])));
}

/** Titre et corps du ticket (anglais, la langue des tickets publics). */
export function issueFor(changes, { spec, build }) {
  const broken = changes.filter((c) => c.level === 'break');
  const fresh = changes.filter((c) => c.level === 'new');
  const first = (broken[0] ?? fresh[0]).text.replace(/`/g, '').replace(/\.$/, '');
  const more = changes.length > 1 ? ` (+${changes.length - 1})` : '';
  const title = `${broken.length ? 'Discord change may break Vespry' : 'Discord added something new'}: ${first}`.slice(0, 180) + more;
  const list = (items) => items.map((c) => `- [ ] ${c.text}`);
  const body = [
    'Opened automatically by the daily Discord watch.',
    ...(broken.length ? ['', '### May break exports', '', ...list(broken)] : []),
    ...(fresh.length ? ['', '### New, not handled yet', '', 'Unknown data stays in the JSON export. It may be missing from HTML, TXT and CSV.', '', ...list(fresh)] : []),
    '', '### What to do', '',
    '1. Check the change on a real message, then update the engine (`src/engine/`) or the bridge (`src/content/rest-bridge.ts`).',
    '2. Run `node scripts/discord-watch/watch.mjs --accept` and commit `known.json` with the fix.',
    '3. Nothing to fix? Do step 2 alone and close this issue. The same change is never reported twice.',
    '', `Sources: [Discord API spec](https://github.com/discord/discord-api-spec/commits/main/specs/openapi.json) (\`${spec ?? 'not read'}\`), Discord web build \`${build ?? 'not read'}\`.`,
    '', ...changes.map((c) => `<!-- discord-watch: ${c.id} -->`),
  ].join('\n');
  return { title, body };
}
