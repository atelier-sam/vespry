/**
 * Page d'accueil : « la ronde de nuit ». Le ciel et la chouette sont dessinés
 * dans la même grille de pixels que la mascotte de l'extension ; la carte de la
 * chouette est lue dans ../../src/ui/owl.ts, jamais recopiée.
 */
import { H } from './home-strings.mjs';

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
  return `<svg class="owl-live ${cls}" viewBox="-1 -1 ${rows[0].length + 2} ${rows.length + 2}" shape-rendering="crispEdges" aria-hidden="true">
  ${rim}${body}
  <g class="owl-pupils">${pupils.map(([x, y]) => rect(x, y, palette.p)).join('')}</g>
  <g class="owl-lids">${pupils.map(([x, y]) => rect(x - 1, y - 1, palette.f, 3, 3) + rect(x - 1, y, palette.o, 3, 1)).join('')}</g>
</svg>`;
}

const PAUSE = '<svg viewBox="0 0 12 12" aria-hidden="true" shape-rendering="crispEdges"><path class="i-pause" d="M2 1h3v10H2zM7 1h3v10H7z"/><path class="i-play" d="M3 1h2v1h2v2h2v4H7v2H5v1H3z"/></svg>';

export function homePage(l, { T, stores, page, owl, guide, support, footerLinks, esc, GITHUB, ORIGIN, home }) {
  const t = T[l];
  const h = H[l];
  const d = h.demo;
  const num = (n) => new Intl.NumberFormat(l === 'fr' ? 'fr-FR' : 'en-US').format(n);
  const lazy = ' loading="lazy" decoding="async"';
  const faq = h.faq.items.map(([q, a]) => [q, a.replace('{ban}', guide('ban')).replace('{support}', support)]);

  const channels = [['vespry', 1204], ['general', 6480], ['roadmap', 2310], ['design', 2486]];
  const total = channels.reduce((s, [, n]) => s + n, 0);

  const key = (k) => `<span class="k">"${k}"</span>`;
  const str = (s) => `<span class="s">"${esc(s)}"</span>`;
  const json = `{
  ${key('guild')}: { ${key('name')}: ${str('Studio Kitsune')} },
  ${key('channel')}: { ${key('name')}: ${str('vespry')}, ${key('typeName')}: ${str('GUILD_TEXT')} },
  ${key('messageCount')}: 1204,
  ${key('messages')}: [{
    ${key('typeName')}: ${str('REPLY')},
    ${key('timestamp')}: ${str('2026-05-20T09:04:00Z')},
    ${key('author')}: { ${key('username')}: ${str('tanuki')} },
    ${key('content')}: ${str(h.zip.line)},
    ${key('attachments')}: [{
      ${key('localPath')}: ${str('media/vespry/image-2.png')}
    }]
  }]
}`;
  const csv = [
    ['AuthorID', 'Author', 'Date', 'Content'],
    ['417…208', 'Tanuki', '2026-05-20T09:04:00Z', h.zip.line],
    ['385…114', 'Sora', '2026-05-20T09:06:00Z', h.zip.line2],
  ];
  const txt = `Studio Kitsune · #vespry
1204 messages
============================================================

[2026-05-20 09:04] Tanuki
  ${h.zip.reply} Kitsune : ${h.whole.chat[0][1].slice(0, 44)}
${h.zip.line}
  [image : image-2.png → media/vespry/image-2.png]

[2026-05-20 09:06] Sora
${h.zip.line2}`;

  const files = [['html', 'html/vespry.html'], ['json', 'json/vespry.json'], ['csv', 'csv/vespry.csv'], ['txt', 'txt/vespry.txt']];
  const view = {
    html: `<div class="page" tabindex="0"><strong>#vespry</strong><p>Studio Kitsune · ${num(1204)} ${d.messages}</p><ol>${h.whole.chat.map(([who, text], i) => `<li><span aria-hidden="true">${who[0]}</span><b>${who}<time>2026-05-20 09:0${i + 3}</time></b>${i === 1 ? `<q>${h.whole.chat[0][0]} ${h.whole.chat[0][1]}</q>` : ''}<p>${text}</p></li>`).join('')}</ol></div>`,
    json: `<pre tabindex="0">${json}</pre>`,
    csv: `<div class="sheet" tabindex="0"><table><thead><tr>${csv[0].map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${csv.slice(1).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
    txt: `<pre tabindex="0">${esc(txt)}</pre>`,
  };

  const I = h.install;
  const btn = (href, label, kind) => `<a class="btn${kind ? ` btn--${kind}` : ''}" href="${href}">${label}</a>`;
  const row = (icons, name, live, url, wait) => `<li class="browser">
          <span class="browser__icons">${icons.map((i) => `<img src="/img/${i}.svg" width="44" height="44" alt="" loading="lazy">`).join('')}</span>
          <div><h3>${name}</h3><p>${live ? I.live : wait}</p></div>
          ${live ? btn(url, I.add.replace('{b}', name), 'ink') : btn(stores.releases, I.manual, 'line')}
        </li>`;
  const mark = (v) => {
    const yes = /^(Yes|Oui|Built in|Incluses|Automatic|Automatique)$/.test(v);
    const no = /^(No|Non)$/.test(v);
    return `<td${yes ? ' class="yes"' : no ? ' class="no"' : ''}>${v}</td>`;
  };

  const body = `<main id="top">
  <section class="hero" aria-labelledby="hero-h">
    <canvas class="sky" data-sky="dusk" aria-hidden="true"></canvas>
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

  <section class="band zip" id="features" aria-labelledby="zip-h">
    <div class="wrap">
      <div class="head"><h2 id="zip-h">${h.zip.h2}</h2><p>${h.zip.p}</p></div>
      <div class="zip__box">
        <div class="tree" role="tablist" aria-label="${h.zip.tree}" aria-orientation="vertical">
          <p class="tree__root" role="presentation">studio-kitsune.zip</p>
          ${files.map(([id, path], i) => `<button role="tab" type="button" id="tab-${id}" aria-controls="file-${id}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ''}><span>${path.split('/')[0]}/</span>${path.split('/')[1]}</button>`).join('\n          ')}
          <p class="tree__rest" role="presentation">media/ video/ audio/ files/<br>INDEX.md manifest.json</p>
        </div>
        <div class="zip__view">
          ${files.map(([id]) => `<div role="tabpanel" id="file-${id}" aria-labelledby="tab-${id}"><p class="zip__note">${h.zip.notes[id]}</p><div class="file file--${id}">${view[id]}</div></div>`).join('\n          ')}
        </div>
      </div>
    </div>
  </section>

  <section class="band panel" aria-labelledby="app-h">
    <div class="wrap">
      <div class="head"><h2 id="app-h">${h.app.h2}</h2><p>${h.app.p} <a href="${guide('export-channel')}">${h.app.link}</a></p></div>
      <img class="panel__img" src="/img/panel-${l}.webp" width="1920" height="1257" alt="${esc(h.app.alt)}"${lazy}>
    </div>
  </section>

  <section class="band whole" id="saved" data-mode="vespry" aria-labelledby="whole-h">
    <div class="wrap whole__grid">
      <div>
        <h2 id="whole-h">${h.whole.h2}</h2>
        <p>${h.whole.p}</p>
        <div class="switch" role="radiogroup" aria-labelledby="whole-h">
          <label><input type="radio" name="mode" value="discord"><span>${h.whole.a}</span></label>
          <label><input type="radio" name="mode" value="vespry" checked><span>${h.whole.b}</span></label>
        </div>
      </div>
      <ol class="chat">
        ${h.whole.chat.map(([who, text, you], i) => `<li class="${you ? 'is-you' : 'is-other'}" style="--i:${i}"><span class="chat__av" data-who="${who}"></span><div><b>${who}${you ? ` <small>(${h.whole.you})</small>` : ''}</b><p>${text}</p></div>${you ? '' : `<span class="chat__gone" aria-hidden="true">${h.whole.hidden}</span>`}</li>`).join('\n        ')}
      </ol>
    </div>
  </section>

  <section class="band versus" id="compare" aria-labelledby="compare-h">
    <div class="wrap">
      <div class="head"><h2 id="compare-h">${h.compare.h2}</h2></div>
      <div class="table-wrap" tabindex="0" role="region" aria-labelledby="compare-h"><table class="compare">
        <thead><tr>${h.compare.head.map((x) => (x ? `<th scope="col">${x}</th>` : '<td></td>')).join('')}</tr></thead>
        <tbody>${h.compare.rows.map((r) => `<tr><th scope="row">${r[0]}</th>${r.slice(1).map(mark).join('')}</tr>`).join('')}</tbody>
      </table></div>
      <p class="compare__foot">${h.compare.note} <a href="${guide('alternative')}">${h.compare.link}</a></p>
    </div>
  </section>

  <section class="band install" id="install" aria-labelledby="install-h">
    <div class="wrap">
      <div class="head"><h2 id="install-h">${I.h2}</h2><p>${I.p.replace('{v}', stores.version)}</p></div>
      <ul class="browsers">
        ${row(['firefox'], 'Firefox', stores.firefox.live, stores.firefox.url, '')}
        ${row(['chrome'], 'Chrome', stores.chrome.live, stores.chrome.url, I.chromeWait)}
        ${row(['microsoft-edge'], 'Edge', stores.edge.live, stores.edge.url, I.edgeWait)}
        <li class="browser"><span class="browser__icons browser__icons--set">${['brave', 'vivaldi', 'opera', 'arc'].map((i) => `<img src="/img/${i}.svg" width="24" height="24" alt="" loading="lazy">`).join('')}</span><div><h3>${I.others}</h3><p>${stores.chrome.live ? I.othersLive : I.othersWait}</p></div>${stores.chrome.live ? btn(stores.chrome.url, I.add.replace('{b}', 'Chrome'), 'line') : btn(stores.releases, I.manual, 'line')}</li>
      </ul>
      ${stores.chrome.live && stores.edge.live ? '' : `<div class="steps"><h3>${I.stepsH}</h3><ol>${I.steps.map((s) => `<li>${s}</li>`).join('')}</ol></div>`}
    </div>
  </section>

  <section class="band faq" id="questions" aria-labelledby="faq-h">
    <div class="wrap faq__grid">
      <h2 id="faq-h">${h.faq.h2}</h2>
      <div>${faq.map(([q, a]) => `<div class="faq__item"><h3>${q}</h3><p>${a}</p></div>`).join('')}</div>
    </div>
  </section>
</main>

<footer class="dawn" aria-labelledby="close-h">
  <canvas class="sky" data-sky="dawn" aria-hidden="true"></canvas>
  <div class="wrap dawn__cta">
    ${owl('owl-live--sleep')}
    <h2 id="close-h">${h.closeH}</h2>
    <p>${stores.chrome.live ? h.closePLive : h.closeP}</p>
    ${btn('#install', t.cta).replace('<a ', '<a data-install ')}
  </div>
  <div class="foot"><div class="wrap">${footerLinks(l)}</div></div>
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
