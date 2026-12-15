#!/usr/bin/env node
/**
 * Générateur du site public de Vespry (statique, anglais + français).
 *
 *   node build.mjs            → dist/
 *
 * Sources : src/strings.mjs (textes), src/stores.json (état des boutiques),
 * content/guides/<langue>/*.md (guides), ../PRIVACY*.md (confidentialité, la
 * même que celle du dépôt : jamais recopiée, pour qu'elle ne diverge pas).
 *
 * Aucun service tiers au chargement (police, script, mesure d'audience) : un
 * site qui promet de ne rien envoyer ne doit pas contacter Google Fonts.
 */
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import { T } from './src/strings.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = process.env.VESPRY_REPO ?? join(here, '..');
const dist = join(here, 'dist');
const ORIGIN = 'https://vespry.atelier-sam.fr';
const GITHUB = 'https://github.com/atelier-sam/vespry';
const DONATE = 'https://vespry-donors.sam-muselet.workers.dev/donate';
const UPDATED = '2026-12-15';
const LANGS = ['en', 'fr'];

const stores = JSON.parse(await readFile(join(here, 'src', 'stores.json'), 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------------------------------------------------------------- adresses
const home = (l) => (l === 'en' ? '/' : '/fr/');
const guideUrl = (l, g) => `${home(l)}guides/${g.slug}/`;
const PATHS = {
  guides: { en: '/guides/', fr: '/fr/guides/' },
  support: { en: '/support/', fr: '/fr/soutenir/' },
  privacy: { en: '/privacy/', fr: '/fr/confidentialite/' },
};

// ---------------------------------------------------------------- guides
function frontmatter(src) {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(src);
  if (!m) throw new Error('frontmatter absent');
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  meta.next = meta.next.replace(/[[\]]/g, '').split(',').map((s) => s.trim());
  meta.group = Number(meta.group);
  return { ...meta, body: m[2] };
}
const ORDER = ['export-channel', 'export-dms', 'backup', 'resume', 'ban', 'alternative'];
const guides = {};
for (const l of LANGS) {
  const dir = join(here, 'content', 'guides', l);
  const all = await Promise.all((await readdir(dir)).filter((f) => f.endsWith('.md'))
    .map(async (f) => frontmatter(await readFile(join(dir, f), 'utf8'))));
  guides[l] = ORDER.map((id) => {
    const g = all.find((x) => x.id === id);
    if (!g) throw new Error(`guide « ${id} » absent en ${l}`);
    return g;
  });
}
const guideById = (l, id) => {
  const g = guides[l].find((x) => x.id === id);
  if (!g) throw new Error(`lien vers un guide inconnu : @${id}`);
  return g;
};
/** `[texte](@ban)` dans un guide : résolu dans la langue de la page. */
const resolveRef = (l, ref) => {
  if (ref === 'install') return `${home(l)}#install`;
  if (ref === 'support') return PATHS.support[l];
  return guideUrl(l, guideById(l, ref));
};

/** Apostrophes et guillemets typographiques, hors code et hors balises. */
function typo(html, l) {
  return html.split(/(<code[\s\S]*?<\/code>|<pre[\s\S]*?<\/pre>|<[^>]+>)/).map((part, i) => {
    if (i % 2) return part;
    let t = part.replace(/&#39;|'/g, '’');
    if (l === 'fr') t = t.replace(/ ([:;!?»%$])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/(\d) (?=\d{3}\b)/g, '$1\u202f');
    else t = t.replace(/&quot;([^&]*?)&quot;/g, '“$1”');
    return t;
  }).join('');
}
function md(src, l) {
  const withLinks = src.replace(/\]\(@([a-z-]+)\)/g, (_, ref) => `](${resolveRef(l, ref)})`);
  const html = marked.parse(withLinks, { gfm: true })
    .replace(/<table>/g, '<div class="table-wrap" tabindex="0" role="region" aria-label="' + (l === 'fr' ? 'Tableau' : 'Table') + '"><table>')
    .replace(/<\/table>/g, '</table></div>')
    .replace(/<th><\/th>/g, '<td></td>');
  return typo(html, l);
}

// ---------------------------------------------------------------- fichiers statiques
await rm(dist, { recursive: true, force: true });
await cp(join(here, 'public'), dist, { recursive: true });
await cp(join(here, 'src', 'site.css'), join(dist, 'assets', 'site.css'));
const CSS = ['system', 'ui/cards', 'motion/motion', 'layout/layout', 'moments/word-highlight/moment', 'site'];
// Une seule feuille : six requêtes bloquantes coûteraient un aller-retour de plus.
const css = (await Promise.all(CSS.map((f) => readFile(join(dist, 'assets', `${f}.css`), 'utf8')))).join('\n');
const cssName = `site.${createHash('sha256').update(css).digest('hex').slice(0, 10)}.css`;
await writeFile(join(dist, 'assets', cssName), css);

// ---------------------------------------------------------------- gabarits
const ARROW = '<svg class="m-arrow" viewBox="0 0 12 12" aria-hidden="true"><path class="m-arrow__stem" d="M1 6h8"/><path class="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5"/></svg>';
const CHEV = '<svg class="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const LOGO = (l, extra = '') => `<a class="nav__logo" href="${home(l)}"><img class="owl" src="/img/owl.png" alt="" width="28" height="28"${extra}>Vespry</a>`;
const date = (l, d) => new Intl.DateTimeFormat(l === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));

function nav(l, altUrl) {
  const t = T[l];
  const col = (i) => `<div class="menu-col span-4"><p class="t-label">${t.navGroups[i]}</p>
${guides[l].filter((g) => g.group === i).map((g) => `              <a href="${guideUrl(l, g)}">${esc(g.nav)}<span>${esc(g.navline)}</span></a>`).join('\n')}
            </div>`;
  return `<header class="nav">
  <div class="wrap nav__bar">
    <a class="skip-link" href="#top">${t.skip}</a>
    ${LOGO(l)}
    <nav class="nav__links" aria-label="${l === 'fr' ? 'Principal' : 'Main'}">
      <div class="nav__item"><a class="nav__link" href="${home(l)}#features">${t.nav.features}</a></div>
      <div class="nav__item">
        <a class="nav__link" href="${PATHS.guides[l]}">${t.nav.guides} ${CHEV}</a>
        <div class="nav__menu"><div class="wrap grid">
            ${col(0)}
            ${col(1)}
        </div></div>
      </div>
      <div class="nav__item"><a class="nav__link" href="${PATHS.support[l]}">${t.nav.support}</a></div>
      <div class="nav__item"><a class="nav__link" href="${altUrl}" hreflang="${l === 'fr' ? 'en' : 'fr'}" lang="${l === 'fr' ? 'en' : 'fr'}">${t.other}</a></div>
    </nav>
    <div class="nav__actions"><a class="btn btn--primary" href="${home(l)}#install">${t.cta}</a></div>
    <button class="nav__toggle" type="button" aria-expanded="false" aria-label="${t.menu}">
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 5h14M2 13h14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
    </button>
  </div>
</header>`;
}

function footerLinks(l) {
  const t = T[l];
  const f = t.footer;
  const li = (href, label) => `<li><a href="${href}">${esc(label)}</a></li>`;
  return `<div class="closing__links">
      <div class="grid">
        <div class="span-4 stack-4">
          ${LOGO(l, ' loading="lazy"')}
          <p class="footer__lede">${f.lede}</p>
        </div>
        <div class="span-3 footer__col"><h3>${t.navGroups[0]}</h3><ul>${guides[l].filter((g) => g.group === 0).map((g) => li(guideUrl(l, g), g.nav)).join('')}</ul></div>
        <div class="span-3 footer__col"><h3>${t.navGroups[1]}</h3><ul>${guides[l].filter((g) => g.group === 1).map((g) => li(guideUrl(l, g), g.nav)).join('')}${li(`${home(l)}#install`, t.nav.install)}${li(PATHS.support[l], t.nav.support)}</ul></div>
        <div class="span-2 footer__col"><h3>${f.project}</h3><ul>${li(GITHUB, f.source)}${li(`${GITHUB}/releases`, f.changelog)}${li(`${GITHUB}/issues`, f.report)}${li(`${GITHUB}/blob/main/docs/SCHEMA.md`, f.format)}</ul></div>
      </div>
      <div class="footer__legal">
        <span>© 2026 ${f.publisher}</span>
        <span><a href="${PATHS.privacy[l]}">${f.privacy}</a></span>
        <span>${f.legal}</span>
      </div>
    </div>`;
}

function page({ l, url, alt, title, desc, body, schema = [], home: isHome = false, noindex = false }) {
  const t = T[l];
  const other = l === 'en' ? 'fr' : 'en';
  const en = l === 'en' ? url : alt;
  return `<!doctype html>
<html lang="${l}" data-type="software" data-radius="soft" data-ground="sand" data-buttons="tonal" data-motion>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${ORIGIN}${url}">
<link rel="alternate" hreflang="${l}" href="${ORIGIN}${url}">
<link rel="alternate" hreflang="${other}" href="${ORIGIN}${alt}">
<link rel="alternate" hreflang="x-default" href="${ORIGIN}${en}">`}
<meta property="og:type" content="${isHome ? 'website' : 'article'}">
<meta property="og:site_name" content="Vespry">
<meta property="og:locale" content="${t.locale}">
<meta property="og:url" content="${ORIGIN}${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${ORIGIN}/img/share-${l}.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.png" type="image/png">
<meta name="theme-color" content="#dfdedb">
<meta name="site-kind" content="software">
<meta name="page-type" content="software">
<link rel="preload" href="/fonts/mona-sans-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/${cssName}">
${isHome ? `<script>document.documentElement.classList.add('m-enter','mo-js');setTimeout(()=>document.documentElement.classList.add('m-enter-done'),700);setTimeout(()=>document.documentElement.classList.add('mo-safe'),2500)</script>
` : ''}${schema.map((s) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...s }).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body${isHome ? '' : ' class="doc"'}>
${nav(l, alt)}
${body}
<script type="module" src="/assets/system.js"></script>
<script type="module" src="/assets/motion/motion.js"></script>
${isHome ? '<script type="module" src="/assets/layout/layout.js"></script>\n' : ''}</body>
</html>
`;
}

async function write(url, html) {
  const file = join(dist, url, 'index.html');
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, html);
}

// ---------------------------------------------------------------- accueil
const img = (name, l, w, h, alt, extra = '') => `<img src="/img/${name}-${l}.webp" width="${w}" height="${h}" alt="${esc(alt)}"${extra}>`;
const lazy = ' loading="lazy" decoding="async"';

function storeCards(l) {
  const t = T[l].home.install;
  const card = (key, icon, name, wait) => {
    const s = stores[key];
    return `<article class="card store span-4">
          <img src="/img/${icon}.svg" width="40" height="40" alt="" loading="lazy">
          <h3>${name}</h3>
          <p>${s.live ? t.live : wait}</p>
          ${s.live
    ? `<a class="btn btn--primary" href="${s.url}">${t.add.replace('{b}', name)}</a>`
    : `<a class="btn btn--secondary" href="${stores.releases}">${t.manual}</a>`}
        </article>`;
  };
  return [card('firefox', 'firefox', 'Firefox', ''), card('chrome', 'chrome', 'Chrome', t.chromeWait), card('edge', 'microsoft-edge', 'Edge', t.edgeWait)].join('\n        ');
}

const jsonSample = (l) => `<span class="k">"guild"</span>: { <span class="k">"name"</span>: <span class="s">"Studio Kitsune"</span> },
<span class="k">"channel"</span>: {
  <span class="k">"name"</span>: <span class="s">"vespry"</span>,
  <span class="k">"typeName"</span>: <span class="s">"GUILD_TEXT"</span>
},
<span class="k">"messageCount"</span>: 1204,
<span class="k">"messages"</span>: [{
  <span class="k">"typeName"</span>: <span class="s">"REPLY"</span>,
  <span class="k">"timestamp"</span>: <span class="s">"2026-05-20T09:04:00Z"</span>,
  <span class="k">"author"</span>: { <span class="k">"username"</span>: <span class="s">"tanuki"</span> },
  <span class="k">"content"</span>: <span class="s">${l === 'fr' ? '"Et le JSON est *propre*"' : '"And the JSON is *clean*"'}</span>,
  <span class="k">"attachments"</span>: [{
    <span class="k">"localPath"</span>: <span class="s">"media/vespry/image-2.png"</span>
  }]
}]`;

function homePage(l) {
  const t = T[l];
  const h = t.home;
  const faq = h.faq.items.map(([q, a]) => [q, a
    .replace('{ban}', guideUrl(l, guideById(l, 'ban')))
    .replace('{support}', PATHS.support[l])]);
  const body = `<!-- type: software
     deal: hero triptych, nav nav-mega, close close-word, footer footer-columns, rhythm dark-band, buttons tonal, palette stone-blueprint, type mona
     moments: word-highlight (#saved) -->
<main id="top">
  <section class="hero hero--triptych" data-enter aria-labelledby="hero-h">
    <div class="wrap"><div class="hero-text grid hero__grid">
      <div class="span-3">
        <h1 id="hero-h">${h.h1}</h1>
        <p class="hero__lead">${h.lead}</p>
      </div>
      <div class="ly-collage span-6 start-4" role="img" aria-label="${esc(h.collage)}">
        <div class="ly-collage__set is-on">
          <div class="ly-piece" style="left: 0; top: 0; width: 100%; height: 52%">${img('chat', l, 1280, 924, '', ' fetchpriority="high"')}</div>
          <div class="ly-piece" style="left: 0; top: 55%; width: 47.5%; height: 45%">${img('channels', l, 480, 790, '')}</div>
          <div class="ly-piece" style="left: 50.5%; top: 55%; width: 49.5%; height: 45%">${img('settings', l, 622, 936, '')}</div>
        </div>
      </div>
      <div class="span-3 start-10 hero__cta"><a class="btn btn--primary" href="#install">${t.cta}</a></div>
    </div></div>
  </section>

  <section class="section" id="features" aria-labelledby="features-h">
    <div class="wrap">
      <div class="grid grid--top">
        <h2 id="features-h" class="span-5">${h.app.h2}</h2>
        <div class="span-6 start-7 stack-4"><p class="t-body">${h.app.p}</p><a class="link" href="${guideUrl(l, guideById(l, 'export-channel'))}">${h.app.link}</a></div>
      </div>
      <div class="shot fill">${img('panel', l, 1920, 1257, h.app.alt, lazy)}</div>
    </div>
  </section>

  <section class="section ground-inverse" id="resume" aria-labelledby="resume-h">
    <div class="wrap">
      <div class="grid grid--top">
        <h2 id="resume-h" class="span-5">${h.resume.h2}</h2>
        <div class="span-6 start-7 stack-4"><p class="t-body">${h.resume.p}</p>
          <ul class="facts">${h.resume.facts.map((x) => `<li>${x}</li>`).join('')}</ul>
          <a class="link" href="${guideUrl(l, guideById(l, 'resume'))}">${h.resume.link}</a></div>
      </div>
      <div class="shot shot--wide">${img('done', l, 1920, 393, h.resume.alt, lazy)}</div>
    </div>
  </section>

  <section class="section statement" id="saved" data-moment="word-highlight" aria-label="${h.statementLabel}">
    <div class="wrap"><p class="mo-wh__text">${h.statement}</p></div>
  </section>

  <section class="section" id="formats" aria-labelledby="formats-h">
    <div class="wrap">
      <div class="section-head"><h2 id="formats-h">${h.formats.h2}</h2></div>
      <div class="grid">
        <article class="card card--row card--open span-6">
          <h3>${h.formats.cards[0][0]}</h3><p>${h.formats.cards[0][1]}</p>
          <div class="panel"><img class="frame__img" style="object-position: 0 0" src="/img/chat-${l}.webp" width="1280" height="924" alt="${esc(h.formats.chatAlt)}"${lazy}></div>
        </article>
        <article class="card card--row card--open span-6">
          <h3>${h.formats.cards[1][0]}</h3><p>${h.formats.cards[1][1]}</p>
          <div class="panel panel--code" role="img" aria-label="${esc(h.formats.jsonAlt)}"><pre aria-hidden="true">${jsonSample(l)}</pre></div>
        </article>
      </div>
    </div>
  </section>

  <section class="section" id="compare" aria-labelledby="compare-h">
    <div class="wrap">
      <div class="section-head"><h2 id="compare-h">${h.compare.h2}</h2></div>
      <div class="table-wrap" tabindex="0" role="region" aria-labelledby="compare-h"><table class="compare">
        <thead><tr>${h.compare.head.map((x) => (x ? `<th scope="col">${x}</th>` : '<td></td>')).join('')}</tr></thead>
        <tbody>${h.compare.rows.map((r) => `<tr><th scope="row">${r[0]}</th>${r.slice(1).map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>
      <p class="compare__foot"><span class="muted">${h.compare.note}</span> <a class="link" href="${guideUrl(l, guideById(l, 'alternative'))}">${h.compare.link}</a></p>
    </div>
  </section>

  <section class="section ground-surface" id="install" aria-labelledby="install-h">
    <div class="wrap">
      <div class="section-head"><h2 id="install-h">${h.install.h2}</h2><p>${h.install.p.replace('{v}', stores.version)}</p></div>
      <div class="grid stores">
        ${storeCards(l)}
      </div>
      ${stores.chrome.live && stores.edge.live ? '' : `<p class="install__steps">${h.install.steps}</p>`}
    </div>
  </section>

  <section class="section" id="questions" aria-labelledby="faq-h">
    <div class="wrap"><div class="grid grid--top">
      <div class="span-5"><h2 id="faq-h">${h.faq.h2}</h2></div>
      <div class="faq span-6 start-7">
        ${faq.map(([q, a]) => `<div class="faq__item"><h3>${q}</h3><p>${a}</p></div>`).join('\n        ')}
      </div>
    </div></div>
  </section>
</main>

<footer class="footer closing" id="contact" aria-labelledby="close-h">
  <div class="wrap">
    <div class="closing__cta close--word">
      <div class="section-head--split">
        <div><h2 id="close-h">${h.closeH}</h2><p class="t-lead">${stores.chrome.live ? h.closePLive : h.closeP}</p></div>
        <a class="btn btn--primary" href="#install">${t.cta}</a>
      </div>
      <p class="close__word" aria-hidden="true">Vespry</p>
    </div>
    ${footerLinks(l)}
  </div>
</footer>`;
  const schema = [
    {
      '@type': 'SoftwareApplication', name: 'Vespry', url: ORIGIN + home(l), description: h.desc,
      applicationCategory: 'BrowserApplication', operatingSystem: 'Windows, macOS, Linux',
      softwareVersion: stores.version, license: 'https://opensource.org/license/mit',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
      image: `${ORIGIN}/img/share-${l}.jpg`, downloadUrl: stores.firefox.url, sameAs: [GITHUB, stores.firefox.url],
      publisher: { '@type': 'Organization', name: 'L’Atelier de Sam', url: 'https://atelier-sam.fr' },
    },
    { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.replace(/href="\//g, `href="${ORIGIN}/`) } })) },
  ];
  return page({ l, url: home(l), alt: home(l === 'en' ? 'fr' : 'en'), title: h.title, desc: h.desc, body, schema, home: true });
}

// ---------------------------------------------------------------- pages de texte
const docFooter = (l) => `<footer class="footer doc-footer" id="contact"><div class="wrap">${footerLinks(l)}</div></footer>`;
const docPage = ({ l, inner, ...rest }) => page({ l, ...rest, body: `<main id="top"><div class="wrap doc__wrap">${inner}</div></main>\n${docFooter(l)}` });

function guidePage(l, g) {
  const o = l === 'en' ? 'fr' : 'en';
  const url = guideUrl(l, g);
  const t = T[l];
  const inner = `<article class="prose">
      <h1>${typo(esc(g.title), l)}</h1>
      <p class="prose__meta muted">${t.updated.replace('{d}', `<time datetime="${UPDATED}">${date(l, UPDATED)}</time>`)}</p>
      ${md(g.body, l)}
    </article>
    <aside class="next" aria-labelledby="next-h">
      <h2 id="next-h">${t.next}</h2>
      <ul>${g.next.map((id) => guideById(l, id)).map((n) => `<li><a href="${guideUrl(l, n)}"><strong>${esc(n.nav)}</strong><span>${esc(n.navline)}</span></a></li>`).join('')}</ul>
      <a class="btn btn--primary" href="${home(l)}#install">${t.cta}</a>
    </aside>`;
  return docPage({
    l, inner, url, alt: guideUrl(o, guideById(o, g.id)), title: g.title, desc: g.desc,
    schema: [
      { '@type': 'Article', headline: g.title, description: g.desc, inLanguage: l, dateModified: UPDATED, datePublished: '2026-12-15', mainEntityOfPage: ORIGIN + url, image: `${ORIGIN}/img/share-${l}.jpg`, author: { '@type': 'Person', name: 'Samuel Muselet' }, publisher: { '@type': 'Organization', name: 'L’Atelier de Sam', url: 'https://atelier-sam.fr' } },
      { '@type': 'BreadcrumbList', itemListElement: [['Vespry', home(l)], [t.nav.guides, PATHS.guides[l]], [g.nav, url]].map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: ORIGIN + u })) },
    ],
  });
}

function guidesIndex(l) {
  const o = l === 'en' ? 'fr' : 'en';
  const inner = `<div class="prose prose--wide"><h1>${T[l].guidesTitle}</h1>
      <ul class="guide-list">${guides[l].map((g) => `<li><a href="${guideUrl(l, g)}"><h2>${typo(esc(g.title), l)}</h2><p>${esc(g.desc)}</p></a></li>`).join('')}</ul></div>`;
  return docPage({ l, inner, url: PATHS.guides[l], alt: PATHS.guides[o], title: `${T[l].guidesTitle} | Vespry`, desc: T[l].guidesDesc });
}

function supportPage(l) {
  const o = l === 'en' ? 'fr' : 'en';
  const s = T[l].supportPage;
  const eur = (n) => (l === 'fr' ? `${n}\u00a0€` : `€${n}`);
  const inner = `<article class="prose"><h1>${s.h1}</h1>
      ${s.p.map((x) => `<p>${x}</p>`).join('\n      ')}
      <h2>${s.amounts}</h2>
      <div class="amounts">${[3, 5, 10].map((n) => `<a class="btn btn--secondary" href="${DONATE}?amount=${n}">${eur(n)}</a>`).join('')}<a class="btn btn--primary" href="${DONATE}">${s.custom}</a></div>
      <p>${s.after}</p>
      <p>${s.free.replace('{firefox}', stores.firefox.url)}</p></article>`;
  return docPage({ l, inner, url: PATHS.support[l], alt: PATHS.support[o], title: `${s.title} | Vespry`, desc: s.desc });
}

async function privacyPage(l) {
  const o = l === 'en' ? 'fr' : 'en';
  let src = await readFile(join(repo, l === 'en' ? 'PRIVACY.en.md' : 'PRIVACY.md'), 'utf8');
  // Les renvois d'une langue à l'autre sont des fichiers dans le dépôt, des adresses ici.
  src = src.replaceAll('](PRIVACY.en.md)', `](${PATHS.privacy.en})`).replaceAll('](PRIVACY.md)', `](${PATHS.privacy.fr})`);
  const title = l === 'en' ? 'Privacy policy | Vespry' : 'Politique de confidentialité | Vespry';
  const desc = l === 'en' ? 'What data the Vespry extension handles, where it stays and what is never sent anywhere.' : 'Les données que l’extension Vespry traite, où elles restent et ce qui n’est jamais envoyé.';
  return docPage({ l, inner: `<article class="prose">${md(src, l)}</article>`, url: PATHS.privacy[l], alt: PATHS.privacy[o], title, desc });
}

// ---------------------------------------------------------------- écriture
const urls = [];
for (const l of LANGS) {
  const o = l === 'en' ? 'fr' : 'en';
  const add = async (url, alt, html) => { await write(url, html); urls.push({ l, url, alt }); };
  await add(home(l), home(o), homePage(l));
  await add(PATHS.guides[l], PATHS.guides[o], guidesIndex(l));
  for (const g of guides[l]) await add(guideUrl(l, g), guideUrl(o, guideById(o, g.id)), guidePage(l, g));
  await add(PATHS.support[l], PATHS.support[o], supportPage(l));
  await add(PATHS.privacy[l], PATHS.privacy[o], await privacyPage(l));
  const nf = docPage({ l, inner: `<div class="prose"><h1>${T[l].notFound[0]}</h1><p><a href="${home(l)}">${T[l].notFound[1]}</a></p></div>`, url: home(l), alt: home(o), title: `${T[l].notFound[0]} | Vespry`, desc: T[l].notFound[0], noindex: true });
  await writeFile(join(dist, l === 'en' ? '404.html' : 'fr/404.html'), nf);
}
await writeFile(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.map(({ l, url, alt }) => `<url><loc>${ORIGIN}${url}</loc><lastmod>${UPDATED}</lastmod><xhtml:link rel="alternate" hreflang="${l}" href="${ORIGIN}${url}"/><xhtml:link rel="alternate" hreflang="${l === 'en' ? 'fr' : 'en'}" href="${ORIGIN}${alt}"/></url>`).join('\n')}
</urlset>
`);
await writeFile(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
await writeFile(join(dist, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/assets/site.*
  Cache-Control: public, max-age=31536000, immutable
/img/*
  Cache-Control: public, max-age=86400
`);

// ---------------------------------------------------------------- garde : aucun lien interne mort
const known = new Set(urls.map((u) => u.url));
let dead = 0;
for (const { url } of urls) {
  const html = await readFile(join(dist, url, 'index.html'), 'utf8');
  for (const [, href] of html.matchAll(/href="(\/[^"#]*)(?:#[^"]*)?"/g)) {
    if (/\.(css|png|woff2)$/.test(href) || known.has(href)) continue;
    console.error(`✗ lien mort : ${href} dans ${url}`);
    dead += 1;
  }
}
if (dead) process.exit(1);
console.log(`✓ ${urls.length} pages, ${(css.length / 1024).toFixed(0)} Ko de CSS`);
