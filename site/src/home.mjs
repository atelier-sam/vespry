/**
 * Page d'accueil : « la ronde de nuit ». Le ciel et la chouette sont dessinés
 * dans la même grille de pixels que la mascotte de l'extension ; la carte de la
 * chouette est lue dans ../../src/ui/owl.ts, jamais recopiée.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { H } from './home-strings.mjs';
import { CHANNEL, conversation, explorer } from './sample.mjs';

/** Une capture remplacée sous le même nom resterait un jour dans le cache des visiteurs. */
const imageVersion = (name) => createHash('sha256').update(readFileSync(new URL(`../public/img/${name}`, import.meta.url))).digest('hex').slice(0, 8);

/** Chouette animée : pupilles et paupières à part, déplacées par cases entières. */
export function owlSvg(rows, palette, cls = '') {
  const rect = (x, y, fill, w = 1, h = 1) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
  const filled = (x, y) => (rows[y]?.[x] ?? '.') !== '.';
  let rim = '';
  let body = '';
  const pupils = [];
  for (let y = -1; y <= rows.length; y += 1) {
    for (let x = -1; x <= rows[0].length; x += 1) {
      const c = rows[y]?.[x] ?? '.';
      if (c === '.') {
        if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) rim += rect(x, y, '#B3A6E6');
      } else if (c === 'p') {
        pupils.push([x, y]);
        body += rect(x, y, palette.w);
      } else body += rect(x, y, palette[c]);
    }
  }
  // Ailes : deux poses alternées en vol, invisibles le reste du temps.
  const wing = (cells) => cells.map(([x, y, w, h, c]) => rect(x, y, c, w, h) + rect(14 - x - w, y, c, w, h)).join('');
  const wings = `<g class="owl-wings"><g>${wing([[-2, 4, 3, 4, palette.b], [-4, 2, 3, 3, palette.b], [-6, 0, 3, 3, '#B3A6E6']])}</g><g>${wing([[-2, 6, 3, 4, palette.b], [-4, 8, 3, 3, palette.b], [-6, 10, 3, 2, '#B3A6E6']])}</g></g>`;
  return `<svg class="owl-live ${cls}" viewBox="-1 -1 ${rows[0].length + 2} ${rows.length + 2}" shape-rendering="crispEdges" aria-hidden="true">
  ${wings}${rim}${body}
  <g class="owl-pupils">${pupils.map(([x, y]) => rect(x, y, palette.p)).join('')}</g>
  <g class="owl-lids">${pupils.map(([x, y]) => rect(x - 1, y - 1, palette.f, 3, 3) + rect(x - 1, y, palette.o, 3, 1)).join('')}</g>
</svg>`;
}

const PAUSE = '<svg viewBox="0 0 12 12" aria-hidden="true" shape-rendering="crispEdges"><path class="i-pause" d="M2 1h3v10H2zM7 1h3v10H7z"/><path class="i-play" d="M3 1h2v1h2v2h2v4H7v2H5v1H3z"/></svg>';

export function homePage(l, { T, stores, page, owl, guide, support, footerLinks, esc, GITHUB, ORIGIN, home, storeLink, website }) {
  const t = T[l];
  const h = H[l];
  const d = h.demo;
  const num = (n) => new Intl.NumberFormat(l === 'fr' ? 'fr-FR' : 'en-US').format(n);
  const lazy = ' loading="lazy" decoding="async"';
  const faq = h.faq.items.map(([q, a]) => [q, a.replace('{ban}', guide('ban')).replace('{support}', support)]);

  const fr = l === 'fr';
  const channels = [[CHANNEL[l], 1204], [fr ? 'général' : 'general', 6480], ['animation', 2310], [fr ? 'musique' : 'music', 2486]];
  const total = channels.reduce((s, [, n]) => s + n, 0);
  const chat = conversation(l, h.whole.ui);

  const I = h.install;
  // `event` : clic compté par Umami. Ce sont les conversions du site, relevées chaque jour par le robot de suivi.
  const btn = (href, label, kind, event) => `<a class="btn${kind ? ` btn--${kind}` : ''}" href="${href}"${event ? ` data-umami-event="${event}"` : ''}>${label}</a>`;
  const row = (icons, name, live, url, wait) => `<li class="browser">
          <span class="browser__icons">${icons.map((i) => `<img src="/img/${i}.svg" width="44" height="44" alt="" loading="lazy">`).join('')}</span>
          <div><h3>${name}</h3><p>${live ? I.live : wait}</p></div>
          ${live ? btn(storeLink(url), I.add.replace('{b}', name), 'ink', `install-${name.toLowerCase()}`) : btn(stores.releases, I.manual, 'line', 'install-zip')}
        </li>`;
  const mark = (v) => {
    const yes = /^(Yes|Oui|Built in|Incluses|Automatic|Automatique)\b/.test(v);
    const no = /^(No|Non)$/.test(v);
    return `<td${yes ? ' class="yes"' : no ? ' class="no"' : ''}>${v}</td>`;
  };

  const rows = (list) => list.map((r) => `<tr><th scope="row">${r[0]}</th>${r.slice(1).map(mark).join('')}</tr>`).join('');

  const body = `<main id="top">
  <section class="hero" aria-labelledby="hero-h">
    <div class="sky" data-sky="dusk" aria-hidden="true"></div>
    <div class="wrap hero__grid">
      <div class="hero__text">
        <h1 id="hero-h">${h.h1}</h1>
        <p class="hero__lead">${h.lead}</p>
        <div class="hero__cta">${btn('#install', t.cta).replace('<a ', '<a data-install ')}${btn(GITHUB, h.cta2, 'ghost')}</div>
      </div>
      <div class="demo" id="demo" role="group" aria-label="${d.label}" data-state="done"
        data-strings="${esc(JSON.stringify({ ...d, channels, lang: l }))}">
        <div class="demo__perch">${owl('owl-live--perch')}</div>
        <div class="demo__win">
          <div class="demo__bar"><strong>${d.server}</strong><span class="pill" data-pill>${d.done}</span></div>
          <div class="demo__body">
            <ul class="demo__channels">${channels.map(([c, n]) => `<li data-channel="${c}"><span># ${c}</span><b>${num(n)}</b><i></i></li>`).join('')}</ul>
            <div class="demo__log" aria-hidden="true"><ol>${channels.map(([c, n]) => `<li class="ok">✓ #${c} — ${num(n)} msg</li>`).join('')}<li class="ok">${d.log.ready.replace('{s}', d.size)}</li></ol></div>
          </div>
          <div class="demo__foot">
            <div class="blocks" aria-hidden="true"><i></i></div>
            <p class="demo__count"><b data-count>${num(total)}</b> / ${num(total)} ${d.messages}</p>
          </div>
          <div class="demo__dead" aria-hidden="true"><canvas width="96" height="60"></canvas><p><strong>${d.deadH}</strong><span data-dead>${d.deadP}</span></p></div>
        </div>
        <div class="demo__ctl">
          <button class="btn btn--crash" type="button" data-crash>${d.crash}</button>
          <button class="btn btn--icon" type="button" data-pause aria-label="${d.pause}">${PAUSE}</button>
          <p>${d.note}</p>
        </div>
        <p class="sr" aria-live="polite" data-say></p>
      </div>
    </div>
  </section>

  <section class="band film" id="video" aria-labelledby="film-h">
    <div class="wrap">
      <div class="head"><h2 id="film-h">${h.film.h2}</h2><p>${h.film.p}</p></div>
      <div class="film__box" data-perch><video controls playsinline preload="none" width="1920" height="1080" poster="/video/poster-${l}.webp?v=${imageVersion(`../video/poster-${l}.webp`)}" src="/video/vespry-${l}.mp4?v=${imageVersion(`../video/vespry-${l}.mp4`)}" aria-label="${esc(h.film.label)}"></video></div>
    </div>
  </section>

  <section class="band zip" id="features" aria-labelledby="zip-h">
    <div class="wrap">
      <div class="head"><h2 id="zip-h">${h.zip.h2}</h2><p>${h.zip.p}</p></div>
      ${explorer(l, h.zip)}
    </div>
  </section>

  <section class="band panel" aria-labelledby="app-h">
    <div class="wrap">
      <div class="head"><h2 id="app-h">${h.app.h2}</h2><p>${h.app.p} <a href="${guide('export-channel')}">${h.app.link}</a></p></div>
      <div class="panel__box" data-perch><img class="panel__img" src="/img/panel-${l}.webp?v=${imageVersion(`panel-${l}.webp`)}" width="1920" height="1254" alt="${esc(h.app.alt)}"${lazy}></div>
    </div>
  </section>

  <section class="whole" id="saved" aria-labelledby="whole-h">
    <div class="wrap whole__grid">
      <div class="whole__text">
        <h2 id="whole-h">${h.whole.h2}</h2>
        <p>${h.whole.p}</p>
        <div class="switch" data-switch hidden><button type="button" data-to="0">${h.whole.a}</button><button type="button" data-to="1" aria-pressed="true">${h.whole.b}</button></div>
        <table class="tally"><thead><tr><td></td><th scope="col">${h.whole.a}</th><th scope="col">${h.whole.b}</th></tr></thead>
          <tbody>${h.whole.kinds.map(([k, label]) => `<tr data-kind="${k}"><th scope="row">${label}</th><td>${k === 'message' ? chat.yours : k === 'voice' || k === 'video' ? h.whole.link : 0}</td><td data-n="${chat.tally[k]}">${chat.tally[k]}</td></tr>`).join('')}</tbody></table>
      </div>
      <div class="whole__track">
        <div class="win" data-perch>
          <div class="win__bar"><b># ${CHANNEL[l]}</b><span>Studio Kitsune</span></div>
          <div class="win__view" data-hidden="${esc(h.whole.hidden)}"><ol class="chat">
${chat.html}
          </ol><div class="scan" aria-hidden="true"><b>${h.whole.b}</b><b>${h.whole.a}</b></div></div>
        </div>
      </div>
    </div>
  </section>

  <section class="band versus" id="compare" aria-labelledby="compare-h">
    <div class="wrap">
      <div class="head"><h2 id="compare-h">${h.compare.h2}</h2></div>
      <div class="table-wrap" data-perch tabindex="0" role="region" aria-labelledby="compare-h"><table class="compare">
        <thead><tr>${h.compare.head.map((x) => (x ? `<th scope="col">${x}</th>` : '<td></td>')).join('')}</tr></thead>
        <tbody>${rows(h.compare.rows)}</tbody>
      </table></div>
      <details class="more"><summary class="btn btn--ghost"><span>${h.compare.more.replace('{n}', h.compare.full.reduce((n, g) => n + g.rows.length, 0))}</span><span>${h.compare.less}</span></summary>
        <div class="table-wrap" tabindex="0" role="region" aria-label="${h.compare.h2}"><table class="compare">
          <thead><tr>${h.compare.head.map((x) => (x ? `<th scope="col">${x}</th>` : '<td></td>')).join('')}</tr></thead>
          ${h.compare.full.map((g) => `<tbody><tr class="compare__group"><th scope="rowgroup" colspan="4">${g.name}</th></tr>${rows(g.rows)}</tbody>`).join('')}
        </table></div>
      </details>
      <p class="compare__foot">${h.compare.note} <a href="${guide('alternative')}">${h.compare.link}</a></p>
    </div>
  </section>

  <section class="band install" id="install" aria-labelledby="install-h">
    <div class="wrap">
      <div class="head"><h2 id="install-h">${I.h2}</h2><p>${I.p.replace('{v}', stores.version)}</p></div>
      <ul class="browsers" data-perch>
        ${row(['firefox'], 'Firefox', stores.firefox.live, stores.firefox.url, '')}
        ${row(['chrome'], 'Chrome', stores.chrome.live, stores.chrome.url, I.chromeWait)}
        ${row(['microsoft-edge'], 'Edge', stores.edge.live, stores.edge.url, I.edgeWait)}
        <li class="browser"><span class="browser__icons browser__icons--set">${['brave', 'vivaldi', 'opera', 'arc'].map((i) => `<img src="/img/${i}.svg" width="24" height="24" alt="" loading="lazy">`).join('')}</span><div><h3>${I.others}</h3><p>${stores.chrome.live ? I.othersLive : I.othersWait}</p></div>${stores.chrome.live ? btn(storeLink(stores.chrome.url), I.add.replace('{b}', 'Chrome'), 'line', 'install-chrome') : btn(stores.releases, I.manual, 'line', 'install-zip')}</li>
      </ul>
      ${stores.chrome.live && stores.edge.live ? '' : `<div class="steps"><h3>${I.stepsH}</h3><ol>${I.steps.map((s) => `<li>${s}</li>`).join('')}</ol></div>`}
    </div>
  </section>

  <section class="band faq" id="questions" aria-labelledby="faq-h">
    <div class="wrap faq__grid">
      <h2 id="faq-h">${h.faq.h2}</h2>
      <div data-perch>${faq.map(([q, a]) => `<div class="faq__item"><h3>${q}</h3><p>${a}</p></div>`).join('')}</div>
    </div>
  </section>
</main>

<footer class="dawn" aria-labelledby="close-h">
  <div class="sky" data-sky="dawn" aria-hidden="true"></div>
  <div class="wrap dawn__cta">
    ${owl('owl-live--sleep')}
    <h2 id="close-h">${h.closeH}</h2>
    <p>${stores.chrome.live ? h.closePLive : h.closeP}</p>
    <div class="dawn__btns"><button class="btn" type="button" data-play hidden>${h.game.play}</button>${btn('#install', t.cta, 'ghost').replace('<a ', '<a data-install ')}</div>
  </div>
  <div class="game" data-game hidden data-strings="${esc(JSON.stringify(h.game))}"><canvas tabindex="0" aria-label="${esc(h.game.label)}"></canvas>
    <div class="game__hud"><b data-score></b><div class="blocks"><i></i></div><button class="btn btn--icon" type="button" data-quit aria-label="${h.game.quit}"><svg viewBox="0 0 12 12" aria-hidden="true" shape-rendering="crispEdges"><path d="M1 1h2v2h2v2h2V3h2V1h2v2H9v2H7v2h2v2h2v2H9V9H7V7H5v2H3v2H1V9h2V7h2V5H3V3H1z"/></svg></button></div>
    <div class="game__end" hidden><p data-result role="status"></p><div class="dawn__btns"><button class="btn" type="button" data-again>${h.game.again}</button>${btn('#install', t.cta, 'ghost').replace('<a ', '<a data-install ')}</div></div></div>
  <div class="foot"><div class="wrap">${footerLinks(l)}</div></div>
</footer>`;

  const liveStores = [stores.chrome, stores.firefox, stores.edge].filter((s) => s.live).map((s) => s.url);
  const schema = [
    website,
    {
      '@type': 'SoftwareApplication', '@id': `${ORIGIN}/#app`, name: 'Vespry', alternateName: 'Vespry Discord Chat Exporter', url: ORIGIN + home(l), description: h.desc, inLanguage: l,
      applicationCategory: 'BrowserApplication', operatingSystem: 'Windows, macOS, Linux',
      softwareVersion: stores.version, license: 'https://opensource.org/license/mit',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
      isAccessibleForFree: true, featureList: h.features,
      image: `${ORIGIN}/img/share-${l}.jpg`, screenshot: `${ORIGIN}/img/panel-${l}.webp`, installUrl: liveStores, sameAs: [GITHUB, ...liveStores],
      publisher: { '@type': 'Organization', name: 'L’Atelier de Sam', url: 'https://atelier-sam.fr' },
    },
    { '@type': 'VideoObject', name: h.film.h2, description: h.film.desc, inLanguage: l, thumbnailUrl: `${ORIGIN}/video/poster-${l}.jpg`, contentUrl: `${ORIGIN}/video/vespry-${l}.mp4`, uploadDate: '2026-12-23T00:00:00+01:00', duration: 'PT46S', about: { '@id': `${ORIGIN}/#app` } },
    { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.replace(/href="\//g, `href="${ORIGIN}/`) } })) },
  ];
  return page({ l, url: home(l), alt: home(l === 'en' ? 'fr' : 'en'), title: h.title, desc: h.desc, body, schema, home: true });
}
