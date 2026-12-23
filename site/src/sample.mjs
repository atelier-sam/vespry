/**
 * L'export d'exemple, montré tel quel : la liste des fichiers et la conversation
 * viennent de public/demo/<langue>/, écrits par le vrai moteur
 * (scripts/demo/build.mjs). Rien n'est recopié ici, donc rien ne peut mentir.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'demo');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const read = (l, p) => readFileSync(join(root, l, p), 'utf8');
/** Les pages HTML portent leur empreinte : un navigateur garde en mémoire une ancienne redirection de la même adresse. */
const version = (l, p) => (p.endsWith('.html') ? `?v=${createHash('sha256').update(read(l, p)).digest('hex').slice(0, 8)}` : '');
const url = (l, p) => `/demo/${l}/${p.split('/').map(encodeURIComponent).join('/')}${version(l, p)}`;
/** Salon de la démonstration, dans la langue. */
export const CHANNEL = { fr: 'croquis', en: 'sketches' };

const KIND = { html: 'html', json: 'json', csv: 'csv', txt: 'txt', md: 'txt', png: 'image', jpg: 'image', mp4: 'video', ogg: 'audio' };
const ORDER = ['html', 'json', 'csv', 'txt', 'media', 'video', 'audio', 'files', 'emojis', 'avatars', ''];

/** Explorateur : chaque fichier est un vrai lien, qui marche aussi sans script. */
export function explorer(l, t) {
  const { files, zipSize } = JSON.parse(read(l, 'tree.json'));
  const nf = new Intl.NumberFormat(l === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 1 });
  const size = (n) => (n < 1000 ? `${n} ${l === 'fr' ? 'o' : 'B'}` : `${nf.format(n / 1000)} ${l === 'fr' ? 'Ko' : 'KB'}`);
  const groups = new Map(ORDER.map((g) => [g, []]));
  for (const f of files) groups.get(f.path.includes('/') ? f.path.split('/')[0] : '').push(f);
  const first = `html/${CHANNEL[l]}.html`;
  const link = (f) => `<li><a href="${url(l, f.path)}" target="_blank" data-file="${esc(f.path)}" data-kind="${KIND[f.path.split('.').pop()]}"${f.path === first ? ' aria-current="true"' : ''}><span>${esc(f.path.split('/').pop())}</span><small>${size(f.size)}</small></a></li>`;
  const tree = [...groups].filter(([, fs]) => fs.length).map(([g, fs]) => `<li>${g ? `<b>${g}/</b>` : ''}<ul>${fs.map(link).join('')}</ul></li>`).join('');
  return `<div class="zip__box" data-perch data-zip data-strings="${esc(JSON.stringify(t.ui))}" data-root="/demo/${l}/">
        <div class="tree"><p class="tree__root">studio-kitsune.zip <small>${size(zipSize)}</small></p><ul class="tree__list" tabindex="0" aria-label="${t.tree}">${tree}</ul>
          <a class="btn tree__zip" href="/demo/${l}/studio-kitsune.zip" download>${t.download}</a></div>
        <div class="zip__view">
          <div class="zip__bar"><button type="button" class="zip__back" data-back hidden>← ${t.ui.back}</button><b data-name>${first}</b><button type="button" data-copy hidden>${t.ui.copy}</button><a href="${url(l, first)}" target="_blank" data-open>${t.ui.open}</a></div>
          <p class="zip__note" data-note>${t.ui.notes.html}</p>
          <div class="file" data-view aria-live="polite"><iframe src="${url(l, first)}" title="${first}" loading="lazy"></iframe></div>
        </div>
      </div>`;
}

// ---------------------------------------------------------------- conversation
const COLORS = { sora: '#8fc7ff', kitsune: '#ffb27a', tanuki: '#f0b54a', nami: '#9fd0c0', hibouci: '#b3a6e6' };
const YOU = 'tanuki';

export function conversation(l, t) {
  const c = CHANNEL[l];
  const { messages } = JSON.parse(read(l, `json/${c}.json`));
  const files = JSON.parse(read(l, 'tree.json')).files.map((f) => f.path);
  const src = (p) => url(l, p);
  const named = (part) => files.find((f) => f.includes(part));
  const emoji = (id, name) => `<img class="emo" src="${src(named(`_${id}.png`))}" alt=":${name}:" width="22" height="22" loading="lazy">`;
  // Même fuseau que l'export d'exemple : les deux affichages du même message doivent concorder.
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const time = (iso) => clock.format(new Date(iso)).replace(',', '');
  const avatar = (a) => src(named(`avatar_${a.id}`));
  const tally = {};
  const add = (kinds, k, n = 1) => { kinds[k] = (kinds[k] ?? 0) + n; tally[k] = (tally[k] ?? 0) + n; };

  const inline = (text, mentions = []) => esc(text)
    .replace(/```\w*\n?([\s\S]+?)```/g, (_, code) => `<pre>${code.trim()}</pre>`)
    .replace(/&lt;a?:(\w+):(\d+)&gt;/g, (_, name, id) => emoji(id, name))
    .replace(/&lt;@(\d+)&gt;/g, (_, id) => `<i class="at">@${esc(mentions.find((u) => u.id === id)?.global_name ?? '')}</i>`)
    .replace(/\|\|(.+?)\|\|/g, '<span class="spoil" tabindex="0">$1</span>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\n(?=<pre>)/g, '');
  const bars = (wave) => {
    const b = [...Buffer.from(wave, 'base64')];
    return `<svg viewBox="0 0 160 28" aria-hidden="true">${Array.from({ length: 40 }, (_, i) => { const h = Math.max(2, Math.round((b[Math.floor((i / 40) * b.length)] / 255) * 13) * 2); return `<rect x="${i * 4}" y="${14 - h / 2}" width="2" height="${h}"/>`; }).join('')}</svg>`;
  };
  const attachment = (a, k) => {
    const s = src(a.localPath);
    const type = a.content_type.split('/')[0];
    if (type === 'image') { add(k, 'image'); return `<img class="pic" src="${s}" alt="${esc(a.filename)}" width="${a.width}" height="${a.height}" loading="lazy">`; }
    if (type === 'video') { add(k, 'video'); return `<video class="pic" src="${s}" width="${a.width}" height="${a.height}" muted loop playsinline preload="none" data-play></video>`; }
    if (type === 'audio') { add(k, 'voice'); return `<button class="voice" type="button" data-voice="${s}" aria-label="${t.listen}"><svg class="voice__ico" viewBox="0 0 12 12" aria-hidden="true" shape-rendering="crispEdges"><path d="M3 1h2v1h2v2h2v4H7v2H5v1H3z"/></svg>${bars(a.waveform)}<small>0:${String(Math.round(a.duration_secs)).padStart(2, '0')}</small></button>`; }
    add(k, 'file');
    return `<a class="doc-file" href="${s}" target="_blank">${esc(a.filename)}</a>`;
  };
  const poll = (p) => {
    const counts = p.results.answer_counts;
    const all = counts.reduce((s, x) => s + x.count, 0);
    return `<div class="poll"><b>${esc(p.question.text)}</b>${p.answers.map((a) => { const n = counts.find((x) => x.id === a.answer_id).count; return `<p style="--p:${n / all}"><span>${a.poll_media.emoji.name} ${esc(a.poll_media.text)}</span><small>${n}</small></p>`; }).join('')}</div>`;
  };
  const embed = (e, k) => {
    add(k, 'embed');
    return `<div class="embed" style="--c:#${e.color.toString(16)}"><small>${esc(e.author.name)}</small><b>${esc(e.title)}</b><p>${esc(e.description)}</p><dl>${e.fields.map((f) => `<div><dt>${esc(f.name)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}</dl><img class="pic" src="${src(e.image.localPath)}" alt="" width="${e.image.width}" height="${e.image.height}" loading="lazy"></div>`;
  };

  const items = messages.map((m) => {
    const k = {};
    add(k, 'message');
    const you = m.author.username === YOU;
    const out = [];
    const ref = m.referenced_message;
    if (ref) { add(k, 'reply'); out.push(`<p class="ref"><img src="${avatar(ref.author)}" alt="" width="16" height="16" loading="lazy"><b>${ref.author.global_name}</b> ${ref.content ? inline(ref.content) : `${t.voiceRef}`}</p>`); }
    out.push(`<p class="who"><b style="color:${COLORS[m.author.username]}">${m.author.global_name}</b>${m.author.bot ? '<i>APP</i>' : ''}${you ? `<em>${t.you}</em>` : ''}<time>${time(m.timestamp)}</time>${m.pinned ? `<small>${t.pinned}</small>` : ''}</p>`);
    if (m.content) out.push(`<div class="txt">${inline(m.content, m.mentions)}${m.edited_timestamp ? ` <small>${t.edited}</small>` : ''}</div>`);
    if (you && m.attachments?.length) out.push(`<p class="as-link">https://cdn.discordapp.com/…/${esc(m.attachments[0].filename)}</p>`);
    for (const a of m.attachments ?? []) out.push(attachment(a, k));
    for (const s of m.sticker_items ?? []) { add(k, 'sticker'); out.push(`<img class="stick" src="${src(s.localPath)}" alt="${esc(s.name)}" width="120" height="120" loading="lazy">`); }
    for (const s of m.message_snapshots ?? []) { add(k, 'forward'); out.push(`<div class="fwd"><small>↱ ${t.forwarded}</small><div class="txt">${inline(s.message.content)}</div>${s.message.attachments.map((a) => attachment(a, k)).join('')}</div>`); }
    if (m.poll) { add(k, 'poll'); out.push(poll(m.poll)); }
    for (const e of m.embeds ?? []) out.push(embed(e, k));
    if (m.reactions?.length) {
      out.push(`<p class="reacts">${m.reactions.map((r) => `<span>${r.emoji.id ? emoji(r.emoji.id, r.emoji.name) : r.emoji.name} ${r.count}</span>`).join('')}</p>`);
      add(k, 'reaction', m.reactions.reduce((s, r) => s + r.count, 0));
    }
    if (m.thread) { add(k, 'thread'); out.push(`<p class="thread"><b>${esc(m.thread.name)}</b> <span>${t.threadMsgs.replace('{n}', m.thread.message_count)}</span></p>`); }
    return `<li class="${you ? 'is-you' : 'is-other'}" data-kinds='${JSON.stringify(k)}'><img class="ava" src="${avatar(m.author)}" alt="" width="40" height="40"><div>${out.join('')}</div></li>`;
  });
  return { html: items.join('\n'), tally, yours: messages.filter((m) => m.author.username === YOU).length };
}
