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
import { homePage, owlSvg } from './src/home.mjs';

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
// Nom tiré du contenu. Jamais « immutable » : demandé pendant une mise en ligne, le
// fichier répond 404, et le navigateur garderait ce 404 un an (vu le 15/12/2026).
const hashed = async (name, ext) => {
  const src = await readFile(join(here, 'src', `${name}.${ext}`), 'utf8');
  const file = `${name}.${createHash('sha256').update(src).digest('hex').slice(0, 10)}.${ext}`;
  await mkdir(join(dist, 'assets'), { recursive: true });
  await writeFile(join(dist, 'assets', file), src);
  return file;
};
// Le style voyage dans la page : elle ne peut pas arriver sans lui.
const css = await readFile(join(here, 'src', 'site.css'), 'utf8');
const jsName = await hashed('site', 'js');

// La chouette vient du code de l'extension : une seule source pour la mascotte.
const owlSrc = await readFile(join(repo, 'src', 'ui', 'owl.ts'), 'utf8');
const owlRows = [...owlSrc.matchAll(/^ {2}'([.obfwpk]{14})',$/gm)].map((m) => m[1]);
const owlPalette = Object.fromEntries([...owlSrc.matchAll(/\b([obfwpk]): '(#[0-9A-F]{6})'/g)].map((m) => [m[1], m[2]]));
if (owlRows.length !== 13 || Object.keys(owlPalette).length !== 6) throw new Error('carte de la chouette illisible dans src/ui/owl.ts');
const owl = (cls) => owlSvg(owlRows, owlPalette, cls);

// ---------------------------------------------------------------- gabarits
const LOGO = (l, extra = '') => `<a class="nav__logo" href="${home(l)}"><img class="owl" src="/img/owl.png" alt="" width="28" height="28"${extra}>Vespry</a>`;
const date = (l, d) => new Intl.DateTimeFormat(l === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));

function nav(l, altUrl) {
  const t = T[l];
  const o = l === 'fr' ? 'en' : 'fr';
  return `<header class="nav">
  <a class="skip-link" href="#top">${t.skip}</a>
  <div class="wrap nav__bar">
    ${LOGO(l)}
    <nav class="nav__links" id="menu" aria-label="${l === 'fr' ? 'Principal' : 'Main'}">
      <a href="${home(l)}#features">${t.nav.features}</a>
      <a href="${PATHS.guides[l]}">${t.nav.guides}</a>
      <a href="${PATHS.support[l]}">${t.nav.support}</a>
      <a href="${altUrl}" hreflang="${o}" lang="${o}">${t.other}</a>
    </nav>
    <div class="nav__actions"><a class="btn" data-install href="${home(l)}#install">${t.cta}</a></div>
    <button class="nav__toggle" type="button" aria-expanded="false" aria-controls="menu" aria-label="${t.menu}">
      <svg viewBox="0 0 12 12" aria-hidden="true" shape-rendering="crispEdges"><path d="M0 2h12v2H0zM0 8h12v2H0z" fill="currentColor"/></svg>
    </button>
  </div>
</header>`;
}

function footerLinks(l) {
  const t = T[l];
  const f = t.footer;
  const li = (href, label) => `<li><a href="${href}">${esc(label)}</a></li>`;
  return `<div class="foot__grid">
      <div>${LOGO(l, ' loading="lazy"')}<p class="foot__lede">${f.lede}</p></div>
      <div><h3>${t.navGroups[0]}</h3><ul>${guides[l].filter((g) => g.group === 0).map((g) => li(guideUrl(l, g), g.nav)).join('')}</ul></div>
      <div><h3>${t.navGroups[1]}</h3><ul>${guides[l].filter((g) => g.group === 1).map((g) => li(guideUrl(l, g), g.nav)).join('')}${li(`${home(l)}#install`, t.nav.install)}${li(PATHS.support[l], t.nav.support)}</ul></div>
      <div><h3>${f.project}</h3><ul>${li(GITHUB, f.source)}${li(`${GITHUB}/releases`, f.changelog)}${li(`${GITHUB}/issues`, f.report)}${li(`${GITHUB}/blob/main/docs/SCHEMA.md`, f.format)}</ul></div>
    </div>
    <div class="foot__legal">
      <span>© 2026 ${f.publisher}</span>
      <span><a href="${PATHS.privacy[l]}">${f.privacy}</a></span>
      <span>${f.legal}</span>
    </div>`;
}

function page({ l, url, alt, title, desc, body, schema = [], home: isHome = false, noindex = false }) {
  const t = T[l];
  const other = l === 'en' ? 'fr' : 'en';
  const en = l === 'en' ? url : alt;
  return `<!doctype html>
<html lang="${l}"${stores.firefox.live ? ` data-firefox="${stores.firefox.url}"` : ''}>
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
<meta name="theme-color" content="#181420">
<link rel="preload" href="/fonts/jersey-10-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/mona-sans-latin.woff2" as="font" type="font/woff2" crossorigin>
<style>${css}</style>
${schema.map((s) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...s }).replace(/</g, '\\u003c')}</script>`).join('\n')}
<script type="module" src="/assets/${jsName}"></script>
</head>
<body${isHome ? '' : ' class="doc"'}>
${nav(l, alt)}
${body}
</body>
</html>
`;
}

async function write(url, html) {
  const file = join(dist, url, 'index.html');
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, html);
}

// ---------------------------------------------------------------- pages de texte
const docFooter = (l) => `<footer class="foot"><div class="wrap">${footerLinks(l)}</div></footer>`;
const docPage = ({ l, inner, ...rest }) => page({ l, ...rest, body: `<main id="top"><div class="wrap doc__wrap">${inner}</div></main>\n${docFooter(l)}` });

function guidePage(l, g) {
  const o = l === 'en' ? 'fr' : 'en';
  const url = guideUrl(l, g);
  const t = T[l];
  const inner = `<article class="prose">
      <h1>${typo(esc(g.title), l)}</h1>
      <p class="prose__meta">${t.updated.replace('{d}', `<time datetime="${UPDATED}">${date(l, UPDATED)}</time>`)}</p>
      ${md(g.body, l)}
    </article>
    <aside class="next" aria-labelledby="next-h">
      <h2 id="next-h">${t.next}</h2>
      <ul>${g.next.map((id) => guideById(l, id)).map((n) => `<li><a href="${guideUrl(l, n)}"><strong>${esc(n.nav)}</strong><span>${esc(n.navline)}</span></a></li>`).join('')}</ul>
      <a class="btn" href="${home(l)}#install">${t.cta}</a>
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
      <div class="amounts">${[3, 5, 10].map((n) => `<a class="btn btn--ghost" href="${DONATE}?amount=${n}">${eur(n)}</a>`).join('')}<a class="btn" href="${DONATE}">${s.custom}</a></div>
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
  await add(home(l), home(o), homePage(l, {
    T, stores, page, owl, footerLinks, esc, GITHUB, ORIGIN, home, support: PATHS.support[l], guide: (id) => guideUrl(l, guideById(l, id)),
  }));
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
  Cache-Control: public, max-age=0, must-revalidate
/img/*
  Cache-Control: public, max-age=86400
`);

// ---------------------------------------------------------------- garde : aucun lien interne mort
const known = new Set(urls.map((u) => u.url));
let dead = 0;
for (const { url } of urls) {
  const html = await readFile(join(dist, url, 'index.html'), 'utf8');
  for (const [, href] of html.matchAll(/href="(\/[^"#]*)(?:#[^"]*)?"/g)) {
    if (/\.(css|js|png|woff2)$/.test(href) || known.has(href)) continue;
    console.error(`✗ lien mort : ${href} dans ${url}`);
    dead += 1;
  }
}
if (dead) process.exit(1);
console.log(`✓ ${urls.length} pages`);
