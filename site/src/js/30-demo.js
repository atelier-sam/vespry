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
    if (perch) { perch.dataset.mood = 'shock'; look(perch, 0, 0); }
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

