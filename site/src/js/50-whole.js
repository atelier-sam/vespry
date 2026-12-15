// ---------------------------------------------------------------- export de Discord / Vespry
/*
 * Le défilement fait descendre une ligne dans la conversation : au-dessus, ce
 * que garde Vespry ; au-dessous, ce que rend Discord. La version de Discord est
 * une copie de la même liste, découpée à la hauteur de la ligne.
 */
const whole = $('.whole');
if (whole) {
  const track = $('.whole__track', whole);
  const win = $('.win', whole);
  const view = $('.win__view', whole);
  const full = $('.chat', whole);
  const scan = $('.scan', whole);
  const items = $$('li', full);
  const rows = $$('[data-kind]', whole).map((tr) => ({ kind: tr.dataset.kind, cell: $('[data-n]', tr) }));
  const kinds = items.map((li) => JSON.parse(li.dataset.kinds));
  const less = full.cloneNode(true);
  less.classList.add('chat--less');
  less.setAttribute('aria-hidden', 'true');
  less.inert = true;
  $$('.is-other', less).forEach((li) => { li.dataset.gone = view.dataset.hidden; });
  full.after(less);
  whole.classList.add('is-live');

  let height = 0; let ends = []; let raf = 0; let shown = -1;
  const measure = () => {
    height = full.offsetHeight;
    ends = items.map((li) => li.offsetTop + li.offsetHeight * .6);
    track.style.height = calm.matches ? '' : `${win.offsetHeight + height * .85}px`;
    place();
  };
  const put = (p) => {
    const line = p * height;
    const room = view.clientHeight;
    const shift = clamp(line - room * .55, 0, Math.max(0, height - room));
    full.style.transform = `translate3d(0, ${-shift}px, 0)`;
    less.style.transform = `translate3d(0, ${-shift}px, 0)`;
    less.style.clipPath = `inset(${line}px 0 0)`;
    scan.style.transform = `translate3d(0, ${line - shift}px, 0)`;
    scan.dataset.at = p < .02 ? 'start' : p > .985 ? 'end' : '';
    // Une colonne : le décompte est au-dessus, hors de vue pendant le trajet ; il montre le total.
    const n = innerWidth <= 1120 ? items.length : ends.filter((y) => y <= line + 1).length;
    if (n === shown) return;
    shown = n;
    for (const { kind, cell } of rows) {
      const v = kinds.slice(0, n).reduce((s, k) => s + (k[kind] ?? 0), 0);
      if (cell.textContent !== String(v)) {
        cell.textContent = String(v);
        cell.classList.toggle('is-up', v > 0);
        if (!calm.matches && v) cell.animate([{ transform: 'translateY(-5px)' }, { transform: 'none' }], { duration: 220, easing: EASE });
      }
    }
  };
  const place = () => {
    raf = 0;
    if (calm.matches) return;
    const top = parseFloat(getComputedStyle(win).top) || 0;
    const t = track.getBoundingClientRect();
    put(clamp((top - t.top) / Math.max(1, t.height - win.offsetHeight), 0, 1));
  };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(place); }, { passive: true });
  new ResizeObserver(measure).observe(full);
  addEventListener('resize', measure);

  // Les deux étiquettes mènent à chaque bout ; en mouvement réduit, elles basculent sur place.
  const bar = $('[data-switch]', whole);
  bar.hidden = !calm.matches;
  $$('button', bar).forEach((b) => b.addEventListener('click', () => {
    $$('button', bar).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    put(Number(b.dataset.to));
  }));
  measure();
  if (calm.matches) put(1);

  // Vidéo muette jouée quand on la voit ; le vocal se lance d'un clic.
  $$('video[data-play]', full).forEach((v) => { if (!calm.matches) watch(v, (on) => { if (on) v.play().catch(() => {}); else v.pause(); }, .4); else v.controls = true; });
  $$('[data-voice]', full).forEach((b) => {
    let audio = null;
    b.addEventListener('click', () => {
      if (!audio) {
        audio = new Audio(b.dataset.voice);
        const bars = $$('svg:last-of-type rect', b);
        audio.addEventListener('timeupdate', () => bars.forEach((r, i) => r.classList.toggle('on', i / bars.length < audio.currentTime / audio.duration)));
        audio.addEventListener('pause', () => b.classList.remove('is-playing'));
        audio.addEventListener('play', () => b.classList.add('is-playing'));
      }
      if (audio.paused) audio.play(); else audio.pause();
    });
  });
}
