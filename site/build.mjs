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
import { access, cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';
import { T } from './src/strings.mjs';
import { homePage, owlSvg } from './src/home.mjs';
import { uninstallBody } from './src/uninstall.mjs';
import { RELEASES } from './src/releases.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = process.env.VESPRY_REPO ?? join(here, '..');
const dist = join(here, 'dist');
const ORIGIN = 'https://vespry.atelier-sam.fr';
const GITHUB = 'https://github.com/atelier-sam/vespry';
// Serveur communautaire (17/12/2026) : invitation permanente ; un sujet du forum « problèmes » y devient un ticket.
const DISCORD = 'https://discord.gg/kQ5mAmapmE';
const DONORS = 'https://vespry-donors.sam-muselet.workers.dev';
/** Clé PUBLIABLE de Stripe : faite pour être dans une page, elle ne permet que d'afficher le formulaire. */
const STRIPE_KEY = 'pk_live_51TY4WyDfkXElvZw82YuPciWH1LS6OZKnRDHqJH3D4ze0Lpeol8fECIJScBaSkQMQvT82PPcCR6swep64tjv9Mosw00jO87JfOx';
/** Dernière modification des pages sans date propre (accueil, soutien, confidentialité). À changer avec leur texte. */
const UPDATED = '2026-12-21';
/** Clé IndexNow (Bing, et par lui Copilot et ChatGPT) : publique par principe, elle ne vaut que pour CE sous-domaine. */
const INDEXNOW_KEY = 'a08ecc467d603fb64a9587382dbe28c9';
const LANGS = ['en', 'fr'];

const stores = JSON.parse(await readFile(join(here, 'src', 'stores.json'), 'utf8'));
if (RELEASES[0].v !== stores.version) throw new Error(`src/releases.mjs s'arrête à ${RELEASES[0].v}, stores.json annonce ${stores.version}`);
/** Lien vers une boutique, marqué pour que son tableau de bord dise combien d'installations viennent du site. */
const storeLink = (url) => `${url}?utm_source=vespry-site&amp;utm_medium=web`;
/** Le nom que Google affiche au-dessus d'un résultat. Sans ce bloc à la racine, il écrivait « atelier-sam.fr ». */
const website = {
  '@type': 'WebSite', '@id': `${ORIGIN}/#website`, name: 'Vespry', url: `${ORIGIN}/`,
  alternateName: ['Vespry Discord Chat Exporter', 'vespry.atelier-sam.fr'], inLanguage: LANGS,
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------------------------------------------------------------- adresses
const home = (l) => (l === 'en' ? '/' : '/fr/');
const guideUrl = (l, g) => `${home(l)}guides/${g.slug}/`;
const PATHS = {
  guides: { en: '/guides/', fr: '/fr/guides/' },
  support: { en: '/support/', fr: '/fr/soutenir/' },
  privacy: { en: '/privacy/', fr: '/fr/confidentialite/' },
  changelog: { en: '/changelog/', fr: '/fr/nouveautes/' },
  uninstalled: { en: '/uninstalled/', fr: '/fr/desinstalle/' },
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
  for (const k of ['seo', 'updated', 'published']) if (!meta[k]) throw new Error(`« ${k} » absent du guide ${meta.id}`);
  return { ...meta, body: m[2] };
}
const ORDER = ['export-channel', 'export-dms', 'images', 'pdf', 'delete-messages', 'backup', 'resume', 'ban', 'alternative', 'firefox'];
/** Titre pour les moteurs : coupé vers 60 caractères, donc la marque ne s'ajoute que si elle tient. */
const seoTitle = (s) => (s.length <= 50 && !s.includes('Vespry') ?`${s} | Vespry` : s);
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
const hashed = async (name, ext, src) => {
  const file = `${name}.${createHash('sha256').update(src).digest('hex').slice(0, 10)}.${ext}`;
  await mkdir(join(dist, 'assets'), { recursive: true });
  await writeFile(join(dist, 'assets', file), src);
  return file;
};
// Le style voyage dans la page : elle ne peut pas arriver sans lui.
const css = await readFile(join(here, 'src', 'site.css'), 'utf8');
// Un seul fichier envoyé ; les parties de src/js/ se suivent dans l'ordre de leur numéro.
const parts = (await readdir(join(here, 'src', 'js'))).filter((f) => f.endsWith('.js')).sort();
const jsName = await hashed('site', 'js', (await Promise.all(parts.map((f) => readFile(join(here, 'src', 'js', f), 'utf8')))).join('\n'));

// La chouette vient du code de l'extension : une seule source pour la mascotte.
const owlSrc = await readFile(join(repo, 'src', 'ui', 'owl.ts'), 'utf8');
const owlRows = [...owlSrc.matchAll(/^ {2}'([.obfwpk]{14})',$/gm)].map((m) => m[1]);
const owlPalette = Object.fromEntries([...owlSrc.matchAll(/\b([obfwpk]): '(#[0-9A-F]{6})'/g)].map((m) => [m[1], m[2]]));
if (owlRows.length !== 13 || Object.keys(owlPalette).length !== 6) throw new Error('carte de la chouette illisible dans src/ui/owl.ts');
const owl = (cls) => owlSvg(owlRows, owlPalette, cls);

// ---------------------------------------------------------------- gabarits
const LOGO = (l, extra = '') => `<a class="nav__logo" href="${home(l)}"><img class="owl" src="/img/owl.png" alt="" width="28" height="28"${extra}>Vespry</a>`;
const date = (l, d) => new Intl.DateTimeFormat(l === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));

/** Drapeaux en pixels, une bande par colonne pour que le tissu ondule. */
const FLAGS = {
  fr: ['bbbbbwwwwwrrrrr', ...Array(8).fill('bbbbbwwwwwrrrrr'), 'bbbbbwwwwwrrrrr'],
  en: ['wrbbbbwrwbbbbwr', 'bwrbbbwrwbbbrwb', 'bbwrbbwrwbbrwbb', 'wwwwwwwrwwwwwww', 'rrrrrrrrrrrrrrr', 'rrrrrrrrrrrrrrr', 'wwwwwwwrwwwwwww', 'bbwrbbwrwbbrwbb', 'bwrbbbwrwbbbrwb', 'rwbbbbwrwbbbbrw'],
};
const FLAG_COLOR = { b: '#3b55b8', w: '#f4ebd4', r: '#e0485a' };
const flag = (l) => `<svg class="flag" viewBox="0 -1 15 12" aria-hidden="true" shape-rendering="crispEdges">${Array.from({ length: 15 }, (_, x) => `<g style="--c:${x}">${FLAGS[l].map((row, y) => `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${FLAG_COLOR[row[x]]}"/>`).join('')}</g>`).join('')}</svg>`;
const LANG_NAME = { fr: 'Français', en: 'English' };

function nav(l, altUrl, url) {
  const t = T[l];
  const choice = (x) => `<a href="${x === l ? url : altUrl}" hreflang="${x}" lang="${x}"${x === l ? ' aria-current="true"' : ''}>${flag(x)}${LANG_NAME[x]}</a>`;
  return `<header class="nav">
  <a class="skip-link" href="#top">${t.skip}</a>
  <div class="wrap nav__bar">
    ${LOGO(l)}
    <nav class="nav__links" id="menu" aria-label="${l === 'fr' ? 'Principal' : 'Main'}">
      <a href="${home(l)}#features">${t.nav.features}</a>
      <a href="${PATHS.guides[l]}">${t.nav.guides}</a>
      <a href="${PATHS.support[l]}">${t.nav.support}</a>
    </nav>
    <div class="nav__actions">
      <details class="lang"><summary aria-label="${t.lang} : ${LANG_NAME[l]}" title="${t.lang}">${flag(l)}<svg class="lang__chev" viewBox="0 0 7 4" aria-hidden="true" shape-rendering="crispEdges"><path d="M0 0h1v1h1v1h1v1h1V2h1V1h1V0h1v1H6v1H5v1H4v1H3V3H2V2H1V1H0z" fill="currentColor"/></svg></summary><div class="lang__menu">${LANGS.map(choice).join('')}</div></details>
      <a class="btn" data-install href="${home(l)}#install"><span class="cta-long">${t.cta}</span><span class="cta-short">${t.ctaShort}</span></a>
    </div>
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
      <div><h3>${f.project}</h3><ul>${li(GITHUB, f.source)}${li(PATHS.changelog[l], f.changelog)}${li(DISCORD, f.community)}${li(`${GITHUB}/issues`, f.report)}${li(`${GITHUB}/blob/main/docs/SCHEMA.md`, f.format)}</ul></div>
    </div>
    <div class="foot__legal">
      <span>© 2026 ${f.publisher}</span>
      <span><a href="${PATHS.privacy[l]}">${f.privacy}</a></span>
      <span>${f.legal}</span>
      <span>${f.photo}</span>
    </div>`;
}

function page({ l, url, alt, title, desc, body, schema = [], home: isHome = false, noindex = false }) {
  const t = T[l];
  const other = l === 'en' ? 'fr' : 'en';
  const en = l === 'en' ? url : alt;
  return `<!doctype html>
<html lang="${l}"${stores.firefox.live ? ` data-firefox="${storeLink(stores.firefox.url)}"` : ''}${stores.chrome.live ? ` data-chrome="${storeLink(stores.chrome.url)}"` : ''}${stores.edge.live ? ` data-edge="${storeLink(stores.edge.url)}"` : ''}>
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
<script defer src="https://analytics.atelier-sam.fr/script.js" data-website-id="48fb6e28-1b06-4fe5-92cb-8d6e5fc42e65" data-domains="vespry.atelier-sam.fr"></script>
</head>
<body${isHome ? '' : ' class="doc"'}>
${nav(l, alt, url)}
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
      <p class="prose__meta">${t.updated.replace('{d}', `<time datetime="${g.updated}">${date(l, g.updated)}</time>`)}</p>
      ${md(g.body, l)}
    </article>
    <aside class="next" aria-labelledby="next-h">
      <h2 id="next-h">${t.next}</h2>
      <ul>${g.next.map((id) => guideById(l, id)).map((n) => `<li><a href="${guideUrl(l, n)}"><strong>${esc(n.nav)}</strong><span>${esc(n.navline)}</span></a></li>`).join('')}</ul>
      <a class="btn" href="${home(l)}#install">${t.cta}</a>
    </aside>`;
  return docPage({
    l, inner, url, alt: guideUrl(o, guideById(o, g.id)), title: seoTitle(g.seo), desc: g.desc,
    schema: [
      { '@type': 'Article', headline: g.title, description: g.desc, inLanguage: l, dateModified: g.updated, datePublished: g.published, mainEntityOfPage: ORIGIN + url, isPartOf: { '@id': `${ORIGIN}/#website` }, about: { '@id': `${ORIGIN}/#app` }, image: `${ORIGIN}/img/share-${l}.jpg`, author: { '@type': 'Person', name: 'Samuel Muselet' }, publisher: { '@type': 'Organization', name: 'L’Atelier de Sam', url: 'https://atelier-sam.fr' } },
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

/** Nouveautés, écrites pour les utilisateurs (src/releases.mjs). */
function changelogPage(l) {
  const o = l === 'en' ? 'fr' : 'en';
  const c = T[l].changelog;
  const inner = `<article class="prose"><h1>${c.title}</h1>
      ${RELEASES.map((r) => `<h2 id="v${r.v}">${typo(esc(r[l].h), l)}</h2>
      <p class="prose__meta">${c.version.replace('{v}', r.v)}, <time datetime="${r.date}">${date(l, r.date)}</time></p>
      <ul>${r[l].items.map((i) => `<li>${typo(esc(i), l)}</li>`).join('')}</ul>`).join('\n      ')}
      <p><a href="${GITHUB}/blob/main/CHANGELOG.md">${c.tech}</a></p></article>`;
  return docPage({ l, inner, url: PATHS.changelog[l], alt: PATHS.changelog[o], title: seoTitle(c.title), desc: c.desc });
}

const TIERS = [1, 10, 25, 50, 100, 250, 500, 1000]; // donor-service/src/milestones.ts
const LANTERN = '<svg viewBox="0 0 9 12" aria-hidden="true" shape-rendering="crispEdges"><path class="l-metal" d="M3 0h3v1h1v1h1v1H1V2h1V1h1zM1 10h7v2H1z"/><path class="l-glass" d="M1 3h7v7H1z"/><path class="l-flame" d="M4 4h1v1h1v3H3V5h1z"/></svg>';

function supportPage(l) {
  const o = l === 'en' ? 'fr' : 'en';
  const s = T[l].supportPage;
  const eur = (n) => (l === 'fr' ? `${n}\u00a0€` : `€${n}`);
  const urls = { '{github}': GITHUB, '{firefox}': stores.firefox.url, '{issues}': `${GITHUB}/issues`, '{discord}': DISCORD };
  const body = `<main id="top">
  <section class="hero give-hero" aria-labelledby="give-h">
    <div class="sky" data-sky="dusk" aria-hidden="true"></div>
    <div class="wrap hero__grid">
      <div class="hero__text"><h1 id="give-h">${s.h1}</h1><p class="hero__lead">${s.lead}</p>
        <div class="lantern" aria-hidden="true">${owl('owl-live--perch')}<i>${LANTERN}</i></div></div>
      <div class="give" data-give data-step="form" data-api="${DONORS}" data-key="${STRIPE_KEY}" data-strings="${esc(JSON.stringify(s.ui))}">
        <form action="${DONORS}/donate?here=1" method="get" data-form>
          <fieldset><legend>${s.amounts}</legend><div class="coins">${[3, 5, 10, 25].map((n) => `<label><input type="radio" name="amount" value="${n}"${n === 5 ? ' checked' : ''}><span>${eur(n)}</span></label>`).join('')}<label><input type="radio" name="amount" value="custom"><span>${s.custom}</span></label></div></fieldset>
          <label class="field" data-custom hidden>${s.customLabel}<input name="custom" inputmode="decimal" autocomplete="off" maxlength="9"></label>
          <label class="check"><input type="checkbox" name="public">${s.pub}</label>
          <div data-named hidden><label class="field"><span>${s.name} <small>${s.optional}</small></span><input name="name" maxlength="40" autocomplete="nickname"></label>
            <label class="field"><span>${s.message} <small>${s.optional}</small></span><input name="message" maxlength="140" autocomplete="off"></label></div>
          <p class="give__error" role="alert" data-error></p>
          <button class="btn" type="submit">${s.ui.give.replace('{a}', eur(5))}</button>
          <p class="give__note">${s.secure}</p>
        </form>
        <div class="give__pay"><p><b data-sum></b><button type="button" data-back>${s.back}</button></p><div data-slot></div></div>
        <div class="give__done" tabindex="-1" data-done><h2>${s.doneH}</h2><p>${s.doneP}</p><button class="btn btn--ink" type="button" data-more>${s.more}</button></div>
      </div>
    </div>
  </section>
  <section class="band wall" data-wall aria-labelledby="wall-h">
    <div class="wrap">
      <div class="head"><h2 id="wall-h">${s.wallH}</h2><p>${s.wallP}</p></div>
      <p class="wall__now"><b data-total></b> <span data-next></span></p>
      <ol class="tiers" data-perch>${TIERS.map((n, i) => `<li data-tier="${n}">${LANTERN}<b>${s.tiers[i]}</b><small>${n}</small></li>`).join('')}</ol>
      <ul class="wall__list" data-list hidden></ul>
    </div>
  </section>
  <section class="band free" aria-labelledby="free-h">
    <div class="wrap"><h2 id="free-h">${s.freeH}</h2><ul data-perch>${s.free.map(([u, a, b]) => `<li><a href="${urls[u]}"><strong>${a}</strong><span>${b}</span></a></li>`).join('')}</ul><p>${s.after}</p></div>
  </section>
</main>
${docFooter(l)}`;
  return page({ l, url: PATHS.support[l], alt: PATHS.support[o], title: `${s.title} | Vespry`, desc: s.desc, body, home: true });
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
  const add = async (url, alt, html, updated = UPDATED) => { await write(url, html); urls.push({ l, url, alt, updated }); };
  await add(home(l), home(o), homePage(l, {
    T, stores, storeLink, website, page, owl, footerLinks, esc, GITHUB, ORIGIN, home, support: PATHS.support[l], guide: (id) => guideUrl(l, guideById(l, id)),
  }));
  await add(PATHS.guides[l], PATHS.guides[o], guidesIndex(l));
  for (const g of guides[l]) await add(guideUrl(l, g), guideUrl(o, guideById(o, g.id)), guidePage(l, g), g.updated);
  await add(PATHS.changelog[l], PATHS.changelog[o], changelogPage(l), RELEASES[0].date);
  await add(PATHS.support[l], PATHS.support[o], supportPage(l));
  await add(PATHS.privacy[l], PATHS.privacy[o], await privacyPage(l));
  // Hors plan du site et non indexée : on n'y arrive qu'en désinstallant.
  await write(PATHS.uninstalled[l], docPage({ l, ...uninstallBody(l, { DISCORD, GITHUB }), url: PATHS.uninstalled[l], alt: PATHS.uninstalled[o], noindex: true }));
  const nf = docPage({ l, inner: `<div class="prose"><h1>${T[l].notFound[0]}</h1><p><a href="${home(l)}">${T[l].notFound[1]}</a></p></div>`, url: home(l), alt: home(o), title: `${T[l].notFound[0]} | Vespry`, desc: T[l].notFound[0], noindex: true });
  await writeFile(join(dist, l === 'en' ? '404.html' : 'fr/404.html'), nf);
}
await writeFile(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.map(({ l, url, alt, updated }) => `<url><loc>${ORIGIN}${url}</loc><lastmod>${updated}</lastmod><xhtml:link rel="alternate" hreflang="${l}" href="${ORIGIN}${url}"/><xhtml:link rel="alternate" hreflang="${l === 'en' ? 'fr' : 'en'}" href="${ORIGIN}${alt}"/></url>`).join('\n')}
</urlset>
`);
await writeFile(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
await writeFile(join(dist, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY);
// Résumé pour les assistants (llmstxt.org) : les faits, les limites et l'adresse de chaque page. Google dit ne pas le lire.
await writeFile(join(dist, 'llms.txt'), `# Vespry

> Vespry is a free, open-source (MIT) browser extension for Chrome and Firefox that exports Discord servers, channels, threads, forums, direct messages and group chats to HTML, PDF (printed from the HTML page), Excel, JSON, CSV or TXT, or saves the media files only. The file is a .zip saved on the user's own computer.

- Price: free, no message limit, no paid plan, no account. Donations are optional.
- Current version: ${stores.version} (${RELEASES[0].date}). Interface in 15 languages.
- Install: ${[['Chrome Web Store (also for Brave, Vivaldi, Opera, Arc)', stores.chrome], ['Firefox Add-ons', stores.firefox], ['Microsoft Edge Add-ons', stores.edge]].filter(([, s]) => s.live).map(([n, s]) => `${n}: ${s.url}`).join(' ; ')}
- Works inside the open Discord tab. The user never copies a token, and no Vespry server receives messages.
- Saves progress as it goes and resumes after a crash. Later exports fetch only new messages. Daily or weekly backups run while a Discord tab is open.
- Keeps pictures, videos, voice messages, files, reactions, replies, threads, polls and forwarded messages. Optional AES-256 password on the .zip.
- Limits: PDF only through the browser print window, no command line, no mobile app, cannot recover deleted messages, does not save roles or server settings.
- Risk: Discord's terms forbid automating a user account and some people have reported sanctions since March 2026. Vespry lowers that risk by reading slowly and stopping at the first refusal. It does not remove it.
- Vespry is independent and not affiliated with Discord Inc.

## Guides

${guides.en.map((g) => `- [${g.title}](${ORIGIN}${guideUrl('en', g)}): ${g.desc}`).join('\n')}

## Project

- [What's new](${ORIGIN}${PATHS.changelog.en})
- [Privacy policy](${ORIGIN}${PATHS.privacy.en})
- [Source code](${GITHUB})
- [Export file format](${GITHUB}/blob/main/docs/SCHEMA.md)

## Français

${guides.fr.map((g) => `- [${g.title}](${ORIGIN}${guideUrl('fr', g)}): ${g.desc}`).join('\n')}
`);
await writeFile(join(dist, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Permissions-Policy: camera=(), microphone=(), geolocation=()
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/assets/site.*
  Cache-Control: public, max-age=0, must-revalidate
/img/*
  Cache-Control: public, max-age=86400
/video/*
  Cache-Control: public, max-age=31536000, immutable
/demo/*
  Cache-Control: public, max-age=3600
  X-Robots-Tag: noindex
`);

// ---------------------------------------------------------------- garde : aucun lien interne mort
const known = new Set(urls.map((u) => u.url));
let dead = 0;
for (const { url } of urls) {
  const html = await readFile(join(dist, url, 'index.html'), 'utf8');
  for (const [, href] of html.matchAll(/href="(\/[^"#]*)(?:#[^"]*)?"/g)) {
    if (/\.(css|js|png|woff2)$/.test(href) || known.has(href)) continue;
    if (href.startsWith('/demo/') && await access(join(dist, decodeURIComponent(href.split('?')[0]))).then(() => true, () => false)) continue;
    console.error(`✗ lien mort : ${href} dans ${url}`);
    dead += 1;
  }
}
if (dead) process.exit(1);
console.log(`✓ ${urls.length} pages`);
