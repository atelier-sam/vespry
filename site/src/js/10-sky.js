// ---------------------------------------------------------------- forêt en plusieurs plans
/*
 * Chaque plan est un canvas à part, dans la même grille de cases de 3 px. Au
 * défilement, les plans lointains descendent moins vite que la page : la forêt
 * proche passe devant eux. La souris décale tout de quelques pixels.
 */
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
const CELL = 3;
const SIDE = 10; // cases en plus de chaque côté, pour le décalage à la souris
const GROUND = '181420';
const SKIES = {
  dusk: {
    stops: [[0, '181420'], [.18, '221d2e'], [.4, '2c2445'], [.58, '3a2f63'], [.78, '5d4eae'], [.89, 'a4659f'], [.95, 'e08a6d'], [1, 'f0b54a']],
    horizon: .86, stars: 130, moon: true, fireflies: 16,
    trees: [{ c: '7b5aa8', hi: 'a4659f', base: .865, size: .085, d: .3, seed: 11 }, { c: '43347a', hi: '5d4eae', base: .905, size: .13, d: .17, seed: 47 }, { c: GROUND, hi: '2f2650', base: .985, size: .17, d: 0, seed: 29 }],
  },
  dawn: {
    stops: [[0, '181420'], [.1, '221d2e'], [.26, '3a2f63'], [.56, '5d4eae'], [.72, 'b3729f'], [.84, 'ee9a6a'], [.93, 'f0b54a'], [1, 'f4ebd4']],
    horizon: .9, stars: 30, sun: true, fireflies: 0,
    trees: [{ c: 'a0629a', hi: 'ee9a6a', base: .9, size: .09, d: .5, seed: 61 }, { c: '4a3a86', hi: 'b3729f', base: .935, size: .12, d: .26, seed: 23 }, { c: GROUND, hi: '3a2f63', base: .985, size: .15, d: .06, seed: 83 }],
  },
};
const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
const pack = (hex) => { const [r, g, b] = rgb(hex); return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0; };
const dither = (x, y, v) => v * 64 > BAYER[(y & 7) * 8 + (x & 7)];
/** Hasard reproductible : le même paysage à chaque visite et à chaque largeur. */
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function sky(host) {
  const conf = SKIES[host.dataset.sky];
  const layers = [];
  const add = (depth, cls = '') => {
    const cv = document.createElement('canvas');
    if (cls) cv.className = cls;
    host.append(cv);
    const layer = { cv, cx: cv.getContext('2d'), depth };
    layers.push(layer);
    return layer;
  };
  const back = add(.5);
  const orb = conf.moon || conf.sun ? add(conf.sun ? .7 : .42) : null;
  const woods = conf.trees.map((t, i) => {
    if (i === 2) host.mist = add(.1);
    return add(t.d);
  });
  const glow = conf.fireflies ? add(.04) : null;
  let w = 0; let h = 0; let stars = []; let flies = [];

  const paint = (layer, fn) => {
    layer.cv.width = w; layer.cv.height = h;
    const img = layer.cx.createImageData(w, h);
    fn(new Uint32Array(img.data.buffer), (px, x, y, c) => { if (x >= 0 && x < w && y >= 0 && y < h) px[y * w + x] = c; });
    layer.cx.putImageData(img, 0, 0);
  };
  const gradient = (px) => {
    const cols = conf.stops.map(([, c]) => pack(c));
    const { stops } = conf;
    for (let y = 0; y < h; y += 1) {
      const p = Math.min(1, y / (h * conf.horizon));
      let i = 0;
      while (i < stops.length - 2 && p > stops[i + 1][0]) i += 1;
      // Aplats larges, trame serrée entre deux : le texte posé dessus reste lisible.
      const f = clamp(((p - stops[i][0]) / (stops[i + 1][0] - stops[i][0]) - .5) / .5, 0, 1);
      for (let x = 0; x < w; x += 1) px[y * w + x] = dither(x, y, f) ? cols[i + 1] : cols[i];
    }
  };
  /** Un rang de sapins : étages de branches, bord mordu, côté éclairé tramé, sol ondulé. */
  const forest = (px, set, t) => {
    const r = seeded(t.seed);
    const c = pack(t.c);
    const hi = pack(t.hi);
    const size = Math.max(8, Math.round(h * t.size));
    const ground = (x) => Math.round(h * t.base + Math.sin(x / 37 + t.seed) * size * .07 + Math.sin(x / 13) * size * .03);
    for (let x = -size; x < w + size; x += Math.max(2, Math.round(size * (.16 + r() * .42)))) {
      const tall = Math.round(size * (.5 + r() ** 1.4 * .7));
      const tier = Math.max(3, Math.round(tall / (5 + r() * 2)));
      const wide = tall * (.2 + r() * .07);
      const foot = ground(x) + 2;
      for (let k = 0; k < tall; k += 1) {
        const inTier = (k % tier) / tier;
        const half = Math.max(0, Math.round((k / tall) * wide * .72 + inTier * wide * .42 - (r() > .72 ? 1 : 0)));
        const y = foot - tall + k;
        for (let q = -half; q <= half; q += 1) set(px, x + q, y, q < -half * .25 && dither(x + q, y, .5 - (k / tall) * .4) ? hi : c);
      }
    }
    for (let x = 0; x < w; x += 1) for (let y = Math.max(0, ground(x)); y < h; y += 1) px[y * w + x] = c;
  };
  const mist = (px) => {
    const c = pack(conf.sun ? 'e08a6d' : '8f7fd0');
    const mid = h * .925;
    const half = h * .045;
    for (let y = Math.floor(mid - half); y < Math.min(h, mid + half); y += 1) {
      const v = 1 - Math.abs(y - mid) / half;
      for (let x = 0; x < w; x += 1) {
        const n = .5 + .5 * Math.sin(x / 41 + y / 9) * Math.sin(x / 97 + 2);
        if (dither(x, y, v * n * .55)) px[y * w + x] = c;
      }
    }
  };
  const moon = (px, set) => {
    const mx = Math.round(w * .56); const my = Math.round(h * .12); const R = 14;
    for (let y = -R * 3; y <= R * 3; y += 1) for (let x = -R * 3; x <= R * 3; x += 1) {
      const d = Math.hypot(x, y);
      const inside = d <= R + .3 && Math.hypot(x - 7, y + 5) > R - 1.5;
      if (inside) set(px, mx + x, my + y, pack(Math.hypot(x - 5, y + 3) < R + .4 || (x + y) % 9 === 0 ? 'd8cba6' : 'f4ebd4'));
      else if (d > R && dither(mx + x, my + y, (1 - d / (R * 3)) * .22)) set(px, mx + x, my + y, pack('3a2f63'));
    }
  };
  const sun = (px, set) => {
    const sx = Math.round(w * (w < 300 ? .5 : .78)); const sy = Math.round(h * .8); const R = w < 300 ? 24 : 34;
    for (let y = -R * 2; y <= R * 2; y += 1) for (let x = -R * 2; x <= R * 2; x += 1) {
      const d = Math.hypot(x, y);
      if (d <= R) set(px, sx + x, sy + y, pack(dither(x + 200, y + 200, 1.15 - d / R) ? 'fff7e0' : 'f9d489'));
      else if (dither(sx + x, sy + y, (1 - d / (R * 2)) * .8)) set(px, sx + x, sy + y, pack('f0b54a'));
    }
  };
  const star = (s, level) => {
    const { cx } = back;
    cx.putImageData(s.under, Math.max(0, s.x - 1), Math.max(0, s.y - 1));
    cx.fillStyle = level === 1 ? '#f4ebd4' : '#8f82c9';
    cx.fillRect(s.x, s.y, 1, 1);
    if (s.big && level === 1) { cx.fillStyle = '#8f82c9'; [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([x, y]) => cx.fillRect(s.x + x, s.y + y, 1, 1)); }
  };
  const placeStars = (box) => {
    // Aucune étoile derrière un texte.
    const texts = $$('h1, h2, p, .btn', host.parentElement.querySelector('.wrap')).map((el) => el.getBoundingClientRect());
    const r = seeded(77);
    stars = Array.from({ length: Math.round(conf.stars * Math.min(1, w / 400)) }, () => {
      const s = { x: Math.floor(r() * w), y: Math.floor(r() ** 1.5 * h * .55), big: r() > .88, t: r() };
      s.under = back.cx.getImageData(Math.max(0, s.x - 1), Math.max(0, s.y - 1), 3, 3);
      return s;
    }).filter((s) => {
      const x = box.left + (s.x - SIDE) * CELL; const y = box.top + s.y * CELL;
      return !texts.some((b) => x > b.left - 12 && x < b.right + 12 && y > b.top - 12 && y < b.bottom + 12);
    });
    stars.forEach((s) => star(s, 1));
  };
  const draw = (force) => {
    const box = host.getBoundingClientRect();
    const nw = Math.ceil(box.width / CELL) + SIDE * 2;
    const nh = Math.ceil(box.height / CELL);
    // Sans la feuille de style, l'hôte suivrait la taille de ses dessins : on ne dessine pas.
    if (getComputedStyle(host).position !== 'absolute' || nw < 60 || nh < 40 || nh > 900 || (!force && nw === w && nh === h)) return;
    const same = nw === w && nh === h;
    w = nw; h = nh;
    layers.forEach(({ cv }) => { cv.style.cssText += `;width:${w * CELL}px;height:${h * CELL}px;left:${-SIDE * CELL}px`; });
    paint(back, gradient);
    placeStars(box);
    if (same) return;
    // À l'étroit, la lune passerait derrière la chouette : on efface celle d'une fenêtre plus large.
    if (orb) paint(orb, conf.sun ? sun : w < 300 ? () => {} : moon);
    woods.forEach((layer, i) => paint(layer, (px, set) => forest(px, set, conf.trees[i])));
    paint(host.mist, mist);
    if (glow) {
      glow.cv.width = w; glow.cv.height = h;
      const r = seeded(5);
      flies = Array.from({ length: conf.fireflies }, () => ({ x: r() * w, y: h * (.72 + r() * .24), a: r() * 7, v: .25 + r() * .4, p: r() * 7 }));
    }
    host.classList.add('is-drawn');
  };
  draw();
  new ResizeObserver(() => draw()).observe(host);
  // La police change la hauteur des titres : on replace les étoiles une fois chargée.
  document.fonts?.ready.then(() => draw(true));

  // ---- mouvement : défilement et souris, une seule boucle, arrêtée au repos
  let mx = 0; let tx = 0; let raf = 0; let on = false;
  const move = () => {
    raf = 0;
    mx += (tx - mx) * .08;
    const box = host.getBoundingClientRect();
    const gone = conf.sun ? 0 : clamp(-box.top, 0, box.height);
    const rise = conf.sun ? 1 - clamp((innerHeight - box.top) / Math.min(innerHeight, box.height), 0, 1) : 0;
    for (const { cv, depth } of layers) {
      const y = conf.sun ? (depth === .5 && cv === back.cv ? 0 : rise * 420 * depth) : gone * depth;
      cv.style.transform = `translate3d(${(mx * (depth * 30 + 4)).toFixed(2)}px, ${y.toFixed(1)}px, 0)`;
    }
    if (on && Math.abs(tx - mx) > .004) raf = requestAnimationFrame(move);
  };
  const ask = () => { if (on && !raf) raf = requestAnimationFrame(move); };
  let timer = 0; let beat = 0; let shoot = null;
  const tick = () => {
    beat += 1;
    if (beat % 4 === 0) for (let k = 0; k < 3; k += 1) {
      const s = stars[Math.floor(Math.random() * stars.length)];
      if (s) { star(s, 2); setTimeout(() => star(s, 1), 260 + s.t * 500); }
    }
    if (!glow) return;
    const { cx } = glow;
    cx.clearRect(0, 0, w, h);
    for (const f of flies) {
      f.a += (Math.random() - .5) * .7; f.p += .12;
      f.x = (f.x + Math.cos(f.a) * f.v + w) % w;
      f.y = clamp(f.y + Math.sin(f.a) * f.v * .6, h * .7, h * .97);
      const light = Math.sin(f.p);
      if (light < -.2) continue;
      const x = Math.round(f.x); const y = Math.round(f.y);
      if (light > .6) { cx.fillStyle = 'rgba(240,181,74,.35)'; cx.fillRect(x - 1, y, 3, 1); cx.fillRect(x, y - 1, 1, 3); }
      cx.fillStyle = light > .6 ? '#ffe7ab' : '#b98a3c';
      cx.fillRect(x, y, 1, 1);
    }
    // Une étoile filante de temps en temps.
    if (!shoot && beat % 110 === 40) shoot = { x: w * (.1 + Math.random() * .5), y: h * (.03 + Math.random() * .12), k: 0 };
    if (shoot) {
      for (let i = 0; i < 9; i += 1) { cx.fillStyle = `rgba(244,235,212,${(1 - i / 9) * (1 - shoot.k / 12)})`; cx.fillRect(Math.round(shoot.x - i * 2), Math.round(shoot.y - i), 2, 1); }
      shoot.x += 7; shoot.y += 3.5; shoot.k += 1;
      if (shoot.k > 12) shoot = null;
    }
  };
  if (calm.matches) return;
  watch(host, (v) => {
    on = v;
    clearInterval(timer);
    if (!on) return;
    timer = setInterval(tick, 85);
    ask();
  });
  addEventListener('scroll', ask, { passive: true });
  if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', (e) => { tx = .5 - e.clientX / innerWidth; ask(); }, { passive: true });
}
$$('[data-sky]').forEach(sky);
