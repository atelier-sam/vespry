/**
 * Comportements du site : ciel en pixels tramés, chouette, démonstration
 * d'export, explorateur du .zip, bascule « export de Discord / Vespry ».
 * Aucune dépendance, aucune requête. Sans ce script, la page reste complète :
 * le HTML servi montre l'export terminé, tous les fichiers et toute la discussion.
 */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
document.documentElement.classList.add('js');

// ---------------------------------------------------------------- menu du téléphone
const toggle = $('.nav__toggle');
if (toggle) {
  const set = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    document.documentElement.classList.toggle('menu-open', open);
  };
  toggle.addEventListener('click', () => set(toggle.getAttribute('aria-expanded') !== 'true'));
  $$('.nav__links a').forEach((a) => a.addEventListener('click', () => set(false)));
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { set(false); toggle.focus(); }
  });
}

// Sous Firefox, le bouton principal va droit à la boutique.
const ffUrl = document.documentElement.dataset.firefox;
if (ffUrl && /Firefox\//.test(navigator.userAgent) && !/Mobile|Android/.test(navigator.userAgent)) {
  $$('[data-install]').forEach((a) => { a.href = ffUrl; });
}

/** Appelle `fn(visible)` quand l'élément entre ou sort de l'écran. */
const watch = (el, fn, threshold = 0) => new IntersectionObserver((es) => fn(es.at(-1).isIntersecting), { threshold }).observe(el);

// ---------------------------------------------------------------- ciel tramé
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
const SKIES = {
  // [position, couleur] de haut en bas ; `ground` = couleur de la section voisine.
  dusk: { stops: [[0, '181420'], [.2, '221d2e'], [.46, '3a2f63'], [.76, '5d4eae'], [.87, 'a4659f'], [.94, 'e08a6d'], [1, 'f0b54a']], ground: '181420', stars: 110, moon: true },
  dawn: { stops: [[0, '221d2e'], [.24, '3a2f63'], [.6, '5d4eae'], [.75, 'b3729f'], [.86, 'ee9a6a'], [.94, 'f0b54a'], [1, 'f4ebd4']], ground: '181420', stars: 26, moon: false },
};
const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Hasard reproductible : le même paysage à chaque visite et à chaque largeur. */
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function sky(canvas) {
  const conf = SKIES[canvas.dataset.sky];
  const stops = conf.stops.map(([p, c]) => [p, rgb(c)]);
  const ctx = canvas.getContext('2d');
  let stars = [];
  let W = 0;
  let H = 0;
  const draw = () => {
    const box = canvas.getBoundingClientRect();
    const cell = box.width < 700 ? 3 : 4;
    const w = Math.ceil(box.width / cell);
    const h = Math.ceil(box.height / cell);
    // Sans la feuille de style, la taille du canvas suivrait son propre dessin : on ne dessine pas.
    if (getComputedStyle(canvas).position !== 'absolute' || w < 40 || h < 40 || (w === W && h === H)) return;
    W = w; H = h;
    canvas.width = w; canvas.height = h;
    const img = ctx.createImageData(w, h);
    const px = new Uint32Array(img.data.buffer);
    const pack = ([r, g, b]) => (255 << 24) | (b << 16) | (g << 8) | r;
    const cols = stops.map(([, c]) => pack(c));
    const horizon = h * .93;
    for (let y = 0; y < h; y += 1) {
      const p = Math.min(1, y / horizon);
      let i = 0;
      while (i < stops.length - 2 && p > stops[i + 1][0]) i += 1;
      // Aplats larges, trame serrée entre deux : le texte posé dessus reste lisible.
      const f = Math.max(0, Math.min(1, ((p - stops[i][0]) / (stops[i + 1][0] - stops[i][0]) - .62) / .38));
      for (let x = 0; x < w; x += 1) px[y * w + x] = f * 64 > BAYER[(y & 7) * 8 + (x & 7)] ? cols[i + 1] : cols[i];
    }
    // Deux rangs de sapins : le lointain violet, le proche de la couleur de la section suivante.
    const trees = (seed, base, height, color) => {
      const size = Math.round(height); // une case fractionnaire ne s'écrit pas dans le tableau de pixels
      const r = seeded(seed);
      const c = pack(rgb(color));
      for (let x = -size; x < w + size;) {
        const t = Math.round(size * (.55 + r() * .75));
        for (let k = 0; k < t; k += 1) {
          const half = Math.floor((k % 5) * .55 + k * .3);
          const y = Math.round(base - t + k);
          for (let q = x - half; q <= x + half; q += 1) if (q >= 0 && q < w && y >= 0 && y < h) px[y * w + q] = c;
        }
        x += Math.max(1, Math.round(size * (.28 + r() * .5)));
      }
      for (let y = Math.round(base); y < h; y += 1) px.fill(c, y * w, y * w + w);
    };
    trees(11, h * .965, Math.min(32, h * .15), '3a2f63');
    trees(29, h * .965, Math.min(20, h * .1), conf.ground);
    ctx.putImageData(img, 0, 0);
    if (conf.moon && w > 280) { // à l'étroit, elle passerait derrière la chouette
      const mx = Math.round(w * .6);
      const my = Math.round(h * .12);
      const R = 9;
      ctx.fillStyle = '#f4ebd4';
      for (let y = -R; y <= R; y += 1) for (let x = -R; x <= R; x += 1) if (x * x + y * y <= R * R + 2 && (x - 4) ** 2 + (y + 3) ** 2 > 62) ctx.fillRect(mx + x, my + y, 1, 1);
    }
    // Aucune étoile derrière un texte.
    const texts = $$('h1, h2, p, .btn', canvas.parentElement.querySelector('.wrap')).map((el) => el.getBoundingClientRect());
    const free = (s) => {
      const x = box.left + s.x * cell;
      const y = box.top + s.y * cell;
      return !texts.some((b) => x > b.left - 12 && x < b.right + 12 && y > b.top - 12 && y < b.bottom + 12);
    };
    const r = seeded(77);
    stars = Array.from({ length: Math.round(conf.stars * Math.min(1, w / 300)) }, () => {
      const s = { x: Math.floor(r() * w), y: Math.floor(r() ** 1.6 * h * .52), big: r() > .9, t: r() };
      s.under = ctx.getImageData(Math.max(0, s.x - 1), Math.max(0, s.y - 1), 3, 3);
      return s;
    }).filter(free);
    stars.forEach((s) => star(s, 1));
  };
  const star = (s, level) => {
    ctx.putImageData(s.under, Math.max(0, s.x - 1), Math.max(0, s.y - 1));
    if (!level) return;
    ctx.fillStyle = level === 1 ? '#f4ebd4' : '#8f82c9';
    ctx.fillRect(s.x, s.y, 1, 1);
    if (s.big && level === 1) { ctx.fillStyle = '#8f82c9'; ctx.fillRect(s.x - 1, s.y, 1, 1); ctx.fillRect(s.x + 1, s.y, 1, 1); ctx.fillRect(s.x, s.y - 1, 1, 1); ctx.fillRect(s.x, s.y + 1, 1, 1); }
  };
  draw();
  new ResizeObserver(draw).observe(canvas);
  // La police change la hauteur des titres : on replace les étoiles une fois chargée.
  document.fonts?.ready.then(() => { W = 0; draw(); });
  // Scintillement : quelques étoiles par battement, jamais tout le ciel.
  let timer = 0;
  watch(canvas, (on) => {
    clearInterval(timer);
    if (!on || calm.matches) return;
    timer = setInterval(() => {
      for (let k = 0; k < 3; k += 1) {
        const s = stars[Math.floor(Math.random() * stars.length)];
        if (!s) return;
        star(s, 2);
        setTimeout(() => star(s, 1), 260 + s.t * 500);
      }
    }, 340);
  });
}
$$('canvas[data-sky]').forEach(sky);

// ---------------------------------------------------------------- chouette
const perch = $('.owl-live--perch');
if (perch) {
  const pupils = $('.owl-pupils', perch);
  // Le regard se déplace d'une case entière : un demi-pixel trahirait le dessin.
  const look = (x, y) => pupils.setAttribute('transform', `translate(${x} ${y})`);
  perch.look = look;
  addEventListener('pointermove', (e) => {
    if (perch.dataset.mood === 'shock') return;
    const b = perch.getBoundingClientRect();
    const dx = e.clientX - (b.left + b.width / 2);
    const dy = e.clientY - (b.top + b.height / 2);
    look(Math.abs(dx) < 60 ? 0 : Math.sign(dx), Math.abs(dy) < 60 ? 0 : Math.sign(dy));
  }, { passive: true });
  const blink = () => {
    if (!calm.matches && !document.hidden && perch.dataset.mood !== 'shock') {
      perch.classList.add('is-blink');
      setTimeout(() => perch.classList.remove('is-blink'), 130);
    }
    setTimeout(blink, 2600 + Math.random() * 3800);
  };
  setTimeout(blink, 1800);
}

// ---------------------------------------------------------------- démonstration d'export
const demo = $('#demo');
if (demo) {
  const S = JSON.parse(demo.dataset.strings);
  const fmt = new Intl.NumberFormat(S.lang === 'fr' ? 'fr-FR' : 'en-US');
  const total = S.channels.reduce((s, [, n]) => s + n, 0);
  const log = $('.demo__log ol', demo);
  const bar = $('.blocks i', demo);
  const count = $('[data-count]', demo);
  const pill = $('[data-pill]', demo);
  const crash = $('[data-crash]', demo);
  const pause = $('[data-pause]', demo);
  const say = $('[data-say]', demo);
  const dead = $('.demo__dead', demo);
  const rows = S.channels.map(([c]) => $(`[data-channel="${c}"]`, demo));
  const BATCH = 100; // une page d'API Discord, comme dans l'extension
  let ci = 0; let got = 0; let saved = 0;
  let state = 'idle'; let timer = 0; let seen = false;

  const line = (text, cls = '') => {
    const li = document.createElement('li');
    li.textContent = text;
    if (cls) li.className = cls;
    log.append(li);
    while (log.children.length > 14) log.firstChild.remove();
  };
  const paint = () => {
    count.textContent = fmt.format(saved);
    bar.style.setProperty('--p', String(saved / total));
    rows.forEach((r, i) => {
      r.dataset.on = i < ci ? 'done' : i === ci && state !== 'done' ? 'now' : '';
      $('i', r).style.setProperty('--p', i < ci ? '1' : i === ci ? String(got / S.channels[i][1]) : '0');
    });
  };
  const setState = (s) => {
    state = s;
    demo.dataset.state = s;
    pill.textContent = s === 'done' ? S.done : s === 'run' ? S.running : S.paused;
    crash.textContent = s === 'done' ? S.again : S.crash;
    crash.disabled = s === 'dead';
    pause.disabled = s === 'dead' || s === 'done';
    pause.setAttribute('aria-label', s === 'pause' ? S.play : S.pause);
    clearInterval(timer);
    if (s === 'run') timer = setInterval(step, 105);
    paint();
  };
  function step() {
    const [c, n] = S.channels[ci];
    if (got === 0) line(S.log.start.replace('{c}', c));
    const add = Math.min(BATCH, n - got);
    got += add; saved += add;
    line(S.log.batch.replace('{c}', c).replace('{n}', add));
    if (got === n) {
      line(S.log.done.replace('{c}', c).replace('{n}', fmt.format(n)), 'ok');
      ci += 1; got = 0;
      if (ci === S.channels.length) {
        line(S.log.ready.replace('{s}', S.size), 'ok');
        say.textContent = S.done;
        return setState('done');
      }
    }
    return paint();
  }
  const restart = () => { ci = 0; got = 0; saved = 0; log.textContent = ''; setState('run'); };

  /** Neige de l'onglet mort : une trame grossière, redessinée quelques fois puis figée. */
  const snow = () => {
    const cv = $('canvas', dead);
    const cx = cv.getContext('2d');
    const pal = ['#181420', '#221d2e', '#3a2f63', '#5d4eae'];
    const frame = () => {
      for (let y = 0; y < cv.height; y += 1) for (let x = 0; x < cv.width; x += 2) {
        const v = Math.random();
        cx.fillStyle = pal[v > .97 ? 3 : v > .88 ? 2 : v > .5 ? 1 : 0];
        cx.fillRect(x, y, 2, 1);
      }
    };
    frame();
    if (calm.matches) return;
    let k = 0;
    const id = setInterval(() => { frame(); k += 1; if (k > 9) clearInterval(id); }, 70);
  };
  crash.addEventListener('click', () => {
    if (state === 'done') return restart();
    if (state === 'dead') return undefined;
    snow();
    $('[data-dead]', dead).textContent = S.deadP.replace('{n}', fmt.format(saved));
    say.textContent = `${S.deadH}. ${S.deadP.replace('{n}', fmt.format(saved))}`;
    if (perch) { perch.dataset.mood = 'shock'; perch.look(0, 0); }
    setState('dead');
    setTimeout(() => {
      if (perch) delete perch.dataset.mood;
      line(S.log.reopened, 'info');
      line(S.log.resumed, 'info');
      say.textContent = S.log.resumed;
      setState('run');
    }, 2100);
    return undefined;
  });
  pause.addEventListener('click', () => setState(state === 'run' ? 'pause' : 'run'));

  // L'export part quand on le voit ; il attend si on s'en va. Mouvement réduit :
  // l'export terminé reste affiché et ne repart que sur demande.
  let away = false;
  watch(demo, (on) => {
    if (on && !seen && !calm.matches) { seen = true; restart(); }
    else if (!on && state === 'run') { away = true; setState('pause'); }
    else if (on && away) { away = false; setState('run'); }
  }, .25);
  if (calm.matches) { ci = S.channels.length; saved = total; setState('done'); }
}

// ---------------------------------------------------------------- explorateur du .zip
$$('[role="tablist"]').forEach((list) => {
  const tabs = $$('[role="tab"]', list);
  const pick = (tab, focus) => {
    tabs.forEach((x) => {
      const on = x === tab;
      x.setAttribute('aria-selected', String(on));
      x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) tab.focus();
  };
  pick(tabs[0]);
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => pick(tab));
    tab.addEventListener('keydown', (e) => {
      const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      pick(tabs[(to + tabs.length) % tabs.length], true);
    });
  });
});

// ---------------------------------------------------------------- export de Discord / Vespry
const whole = $('.whole');
if (whole) {
  const inputs = $$('input[name="mode"]', whole);
  const set = (v) => { whole.dataset.mode = v; inputs.forEach((i) => { i.checked = i.value === v; }); };
  let touched = false;
  inputs.forEach((i) => i.addEventListener('change', () => { touched = true; set(i.value); }));
  // On montre d'abord ce qui manque, puis la conversation entière, une seule fois.
  if (!calm.matches) {
    set('discord');
    let done = false;
    watch($('.chat', whole), (on) => {
      if (!on || done) return;
      done = true;
      setTimeout(() => { if (!touched) set('vespry'); }, 1500);
    }, .6);
  }
}
