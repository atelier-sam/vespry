// ---------------------------------------------------------------- explorateur du .zip
const zip = $('[data-zip]');
if (zip) {
  const S = JSON.parse(zip.dataset.strings);
  const links = $$('[data-file]', zip);
  const paths = links.map((a) => a.dataset.file).sort((a, b) => b.length - a.length);
  const view = $('[data-view]', zip);
  const copy = $('[data-copy]', zip);
  const html = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escaped = paths.map((p) => html(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  /** Chemins de l'archive en liens, adresses en clair. */
  const linkify = (s) => s.replace(new RegExp(escaped, 'g'), (p) => `<a href="#" data-go="${p}">${p}</a>`);
  const colour = (s) => linkify(html(s)
    .replace(/^(\s*)"([^"]+)":/gm, '$1<span class="k">"$2"</span>:')
    .replace(/: ("(?:[^"\\]|\\.)*")/g, ': <span class="s">$1</span>'));
  const csv = (text) => {
    const rows = [[]]; let cell = ''; let quoted = false;
    const src = text.replace(/^﻿/, '');
    for (let i = 0; i < src.length; i += 1) {
      const c = src[i];
      if (quoted) { if (c === '"' && src[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') quoted = false; else cell += c; }
      else if (c === '"') quoted = true;
      else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
      else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
      else cell += c;
    }
    if (cell) rows.at(-1).push(cell);
    return rows.filter((r) => r.length > 1);
  };
  let raw = null; let turn = 0;
  /**
   * Liens suivis DANS une conversation (image, vocal, vidéo, fil) : sans ceci, le fichier remplaçait la page dans
   * le cadre, coupé, sans retour possible (Samuel, 23/12/2026). L'explorateur l'ouvre, et `trail` garde le chemin.
   */
  const back = $('[data-back]', zip);
  const trail = [];
  const key = (href) => decodeURIComponent(new URL(href, location.href).pathname).replace(/\.html$/, '');
  const inside = (frame, link, top) => {
    const wire = () => {
      const doc = frame.contentDocument;
      if (!doc?.body || doc.URL === 'about:blank' || doc.wired) return;
      doc.wired = true;
      if (top) {
        // Les images se chargent en différé : sans les attendre, la page est trop courte pour revenir au bon endroit.
        const seek = () => frame.contentWindow?.scrollTo(0, top);
        const wait = [...doc.images].map((i) => { i.loading = 'eager'; return i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }); });
        seek(); Promise.all(wait).then(seek);
      }
      doc.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        const a = e.target.closest('a[href]');
        const target = a && links.find((x) => key(x.href) === key(a.href));
        if (!target) return;
        e.preventDefault();
        trail.push({ link, top: frame.contentWindow.scrollY });
        open(target);
        back.focus({ preventScroll: true }); // tout de suite : Échap doit marcher même si le fichier tarde
      });
    };
    frame.addEventListener('load', wire);
    wire();
  };
  const open = async (link, focus, top = 0) => {
    const { file, kind } = link.dataset;
    back.hidden = !trail.length;
    turn += 1;
    const mine = turn;
    links.forEach((a) => a.toggleAttribute('aria-current', a === link));
    links.forEach((a) => { if (a.hasAttribute('aria-current')) a.setAttribute('aria-current', 'true'); });
    $('[data-name]', zip).textContent = file;
    $('[data-note]', zip).textContent = S.notes[kind];
    $('[data-open]', zip).href = link.href;
    if (focus) link.focus({ preventScroll: true });
    raw = null;
    let box;
    if (kind === 'html') { box = document.createElement('iframe'); box.src = link.href; box.title = file; inside(box, link, top); } else if (kind === 'image') {
      box = new Image(); box.src = link.href; box.alt = file;
    } else if (kind === 'video' || kind === 'audio') { box = document.createElement(kind); box.src = link.href; box.controls = true; } else {
      box = document.createElement(kind === 'csv' ? 'div' : 'pre');
      box.tabIndex = 0;
      try {
        const res = await fetch(link.href);
        if (!res.ok) throw new Error(String(res.status));
        raw = await res.text();
      } catch { raw = null; }
      if (mine !== turn) return;
      if (raw === null) box.textContent = S.error;
      else if (kind === 'csv') {
        const [head, ...body] = csv(raw);
        box.className = 'sheet';
        box.innerHTML = `<table><thead><tr>${head.map((c) => `<th scope="col">${html(c)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${linkify(html(c))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      } else box.innerHTML = kind === 'json' ? colour(raw) : linkify(html(raw));
    }
    copy.hidden = raw === null && kind !== 'html';
    view.className = `file file--${kind}`;
    view.replaceChildren(box);
  };
  zip.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    const link = e.target.closest('[data-file]');
    const go = e.target.closest('[data-go]');
    const target = link ?? (go && links.find((a) => a.dataset.file === go.dataset.go));
    if (!target) return;
    e.preventDefault();
    trail.length = 0;
    open(target, Boolean(go));
  });
  const goBack = () => { const from = trail.pop(); if (from) open(from.link, true, from.top); };
  back.addEventListener('click', goBack);
  zip.addEventListener('keydown', (e) => { if (e.key === 'Escape' && trail.length) goBack(); });
  inside($('iframe', view), links.find((a) => a.hasAttribute('aria-current')));
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    const frame = $('iframe', view);
    const text = raw ?? frame?.contentDocument?.body.innerText ?? '';
    try { await navigator.clipboard.writeText(text); copy.textContent = S.copied; } catch { return; }
    setTimeout(() => { copy.textContent = S.copy; }, 1600);
  });
}
