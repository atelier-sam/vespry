// ---------------------------------------------------------------- mini-jeu : avant l'aube
const game = $('[data-game]');
if (game) {
  const S = JSON.parse(game.dataset.strings);
  const cv = $('canvas', game);
  const cx = cv.getContext('2d');
  const scoreEl = $('[data-score]', game);
  const bar = $('.blocks i', game);
  const end = $('.game__end', game);
  const start = $('[data-play].btn');
  const C = 4; // une case du jeu
  const TIME = 30;
  const owlImg = new Image();
  owlImg.src = '/img/owl.png';
  let W = 0; let H = 0; let raf = 0; let last = 0;
  let g = null;
  const keys = new Set();
  const fmt = new Intl.NumberFormat(document.documentElement.lang);

  // Petits dessins, une lettre par couleur.
  const INK = { c: '#f4ebd4', o: '#1f1a33', v: '#8f7fd0', y: '#f0b54a', g: '#5fd39b', r: '#ff8494', d: '#7a2f45', b: '#8fc7ff' };
  const ART = {
    text: ['.ccccccccc.', 'ccccccccccc', 'ccoooooccccc'.slice(0, 11), 'ccccccccccc', 'ccoooooooccc'.slice(0, 11), 'ccccccccccc', '.ccccccccc.', '..cc.......', '..c........'],
    image: ['bbbbbbbbbbb', 'bbbbbbbbyyb', 'bbbbbbbbyyb', 'bbvbbbbbbbb', 'bvvvbbvbbbb', 'vvvvvvvvvbb', 'vvvvvvvvvvv', 'ggggggggggg', 'ggggggggggg'],
    voice: ['vvvvvvvvvvv', 'vvvvvvvcvvv', 'vvvcvvvcvvv', 'vcvcvcvcvcv', 'vcvcvcvcvcv', 'vcvcvcvcvcv', 'vvvcvvvcvvv', 'vvvvvvvcvvv', 'vvvvvvvvvvv'],
    heart: ['...........', '.yyy...yyy.', 'yyyyy.yyyyy', 'yyyyyyyyyyy', 'yyyyyyyyyyy', '.yyyyyyyyy.', '..yyyyyyy..', '...yyyyy...', '.....y.....'],
    crash: ['.rrrrrrrrr.', 'rdddddddddr', 'rrrrrrrrrrr', 'rrdrrrrrdrr', 'rrrdrrrdrrr', 'rrrrrrrrrrr', 'rrrdddddrrr', 'rrdrrrrrdrr', '.rrrrrrrrr.'],
  };
  const POINTS = { text: 1, image: 2, voice: 2, heart: 5 };
  const art = (rows, x, y, s) => rows.forEach((row, j) => [...row].forEach((c, i) => { if (INK[c]) { cx.fillStyle = INK[c]; cx.fillRect(Math.round(x / C) * C + i * s, Math.round(y / C) * C + j * s, s, s); } }));

  const size = () => { const b = game.getBoundingClientRect(); W = b.width; H = b.height; cv.width = W; cv.height = H; cx.imageSmoothingEnabled = false; };
  const spawn = () => {
    const r = Math.random();
    const kind = r < .22 ? 'crash' : r < .62 ? 'text' : r < .8 ? 'image' : r < .95 ? 'voice' : 'heart';
    const speed = (150 + Math.random() * 130 + (TIME - g.left) * 5) * clamp(W / 1100, .62, 1.15);
    g.things.push({ kind, x: W + 20, y: 90 + Math.random() * Math.max(60, H - 260), v: speed, a: Math.random() * 6, w: Math.random() * 22 });
  };
  const say = (text, x, y, color) => g.notes.push({ text, x, y, t: 0, color });
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    const frozen = g.dead > 0;
    if (frozen) { g.dead -= dt; if (g.dead <= 0) say(S.resume, g.x + 50, g.y - 20, INK.g); }
    g.left -= dt;
    if (g.left <= 0) { finish(); return; }
    if (!frozen) {
      const k = 520 * dt;
      if (keys.has('ArrowUp')) g.ty -= k; if (keys.has('ArrowDown')) g.ty += k;
      if (keys.has('ArrowLeft')) g.tx -= k; if (keys.has('ArrowRight')) g.tx += k;
      g.tx = clamp(g.tx, 30, W - 60); g.ty = clamp(g.ty, 60, H - 110);
      g.x += (g.tx - g.x) * Math.min(1, dt * 11); g.y += (g.ty - g.y) * Math.min(1, dt * 11);
      g.next -= dt;
      if (g.next <= 0) { spawn(); g.next = .52 - (TIME - g.left) * .009; }
    }
    cx.clearRect(0, 0, W, H);
    const o = 64;
    g.things = g.things.filter((t) => {
      if (!frozen) t.x -= t.v * dt;
      const y = t.y + Math.sin(now / 400 + t.a) * t.w;
      art(ART[t.kind], t.x, y, C);
      if (!frozen && Math.abs(t.x + 22 - g.x) < 46 && Math.abs(y + 18 - g.y) < 44) {
        if (t.kind === 'crash') { g.dead = 1.1; say(S.crash, g.x + 50, g.y - 10, INK.r); } else {
          const n = POINTS[t.kind]; g.score += n; g.pop = .16; say(`+${n}`, t.x, y, INK.y);
          scoreEl.textContent = S.score.replace('{n}', fmt.format(g.score));
        }
        return false;
      }
      return t.x > -60;
    });
    g.pop = Math.max(0, g.pop - dt);
    // Chouette : ailes en deux poses, image figée et tremblante pendant un plantage.
    const x = Math.round((g.x - o / 2 + (frozen ? (Math.random() - .5) * 8 : 0)) / 2) * 2;
    const y = Math.round((g.y - o / 2 - g.pop * 30) / 2) * 2;
    const up = Math.floor(now / 90) % 2 === 0;
    cx.fillStyle = INK.v;
    for (const s of [-1, 1]) for (let i = 0; i < 4; i += 1) cx.fillRect(g.x + s * (26 + i * 8) - 4, g.y + (frozen ? 10 : up ? -4 - i * 7 : 6 + i * 5), 8, 14 - i * 2);
    if (frozen) cx.globalAlpha = .55;
    cx.drawImage(owlImg, x, y, o, o);
    cx.globalAlpha = 1;
    cx.font = '28px "Jersey 10", sans-serif';
    g.notes = g.notes.filter((n) => {
      n.t += dt;
      cx.globalAlpha = clamp(2 - n.t * 1.8, 0, 1);
      cx.fillStyle = INK.o; cx.fillText(n.text, Math.min(n.x, W - cx.measureText(n.text).width - 12) + 2, n.y - n.t * 30 + 2);
      cx.fillStyle = n.color; cx.fillText(n.text, Math.min(n.x, W - cx.measureText(n.text).width - 12), n.y - n.t * 30);
      cx.globalAlpha = 1;
      return n.t < 1.2;
    });
    if (g.left > TIME - 3.5) {
      cx.font = `${W < 600 ? 26 : 38}px "Jersey 10", sans-serif`; cx.fillStyle = INK.c; cx.textAlign = 'center';
      cx.fillText(S.hint, W / 2, 110); cx.textAlign = 'left';
    }
    bar.style.setProperty('--p', String(g.left / TIME));
  };
  const open = () => {
    document.documentElement.classList.add('playing');
    game.hidden = false; end.hidden = true;
    size();
    g = { x: 120, y: H / 2, tx: W * .25, ty: H * .4, left: TIME, score: 0, things: [], notes: [], next: .2, dead: 0, pop: 0 };
    scoreEl.textContent = S.score.replace('{n}', '0');
    game.closest('.dawn').scrollIntoView({ block: 'start', behavior: 'auto' });
    cv.focus({ preventScroll: true });
    cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const finish = () => {
    cancelAnimationFrame(raf); raf = 0;
    cx.clearRect(0, 0, W, H);
    const best = Number(store.get('vespry.game') ?? 0);
    const record = g.score > best;
    if (record) store.set('vespry.game', String(g.score));
    $('[data-result]', game).innerHTML = `<b>${S.end.replace('{n}', fmt.format(g.score))}</b><span>${record ? S.newRecord : S.record.replace('{n}', fmt.format(best))}</span>`;
    end.hidden = false;
    $('[data-again]', game).focus({ preventScroll: true });
  };
  const quit = () => {
    cancelAnimationFrame(raf); raf = 0; keys.clear();
    game.hidden = true;
    document.documentElement.classList.remove('playing');
    start.focus({ preventScroll: true });
  };
  const aim = (e) => { if (!g) return; const b = cv.getBoundingClientRect(); g.tx = e.clientX - b.left; g.ty = e.clientY - b.top; };
  cv.addEventListener('pointermove', aim);
  cv.addEventListener('pointerdown', aim);
  game.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') quit();
    else if (e.key.startsWith('Arrow') && raf) { e.preventDefault(); keys.add(e.key); }
  });
  game.addEventListener('keyup', (e) => keys.delete(e.key));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) last = performance.now(); });
  addEventListener('resize', () => { if (!game.hidden) size(); });
  start.hidden = false;
  start.addEventListener('click', open);
  $('[data-again]', game).addEventListener('click', open);
  $('[data-quit]', game).addEventListener('click', quit);
  $('.game__end [data-install]', game).addEventListener('click', quit);
}
