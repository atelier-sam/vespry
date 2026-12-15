// ---------------------------------------------------------------- chouettes
const perch = $('.owl-live--perch');
/** Le regard se déplace d'une case entière : un demi-pixel trahirait le dessin. */
const look = (owl, x, y) => $('.owl-pupils', owl).setAttribute('transform', `translate(${x} ${y})`);
const awake = new Set(perch ? [perch] : []);
let eyes = 0;
addEventListener('pointermove', (e) => {
  if (eyes) return;
  eyes = requestAnimationFrame(() => {
    eyes = 0;
    for (const owl of awake) {
      if (owl.dataset.mood === 'shock') continue;
      const b = owl.getBoundingClientRect();
      const dx = e.clientX - (b.left + b.width / 2);
      const dy = e.clientY - (b.top + b.height / 2);
      look(owl, Math.abs(dx) < b.width / 2 ? 0 : Math.sign(dx), Math.abs(dy) < b.height / 2 ? 0 : Math.sign(dy));
    }
  });
}, { passive: true });
const blink = () => {
  if (!calm.matches && !document.hidden) for (const owl of awake) {
    if (owl.dataset.mood === 'shock') continue;
    owl.classList.add('is-blink');
    setTimeout(() => owl.classList.remove('is-blink'), 130);
  }
  setTimeout(blink, 2600 + Math.random() * 3800);
};
setTimeout(blink, 1800);

/*
 * Celle du premier écran s'envole quand on descend : elle se pose sur le bloc
 * qu'on regarde (`data-perch`), et dans le coin quand il n'y en a pas. Posée,
 * elle est ancrée dans la page et défile avec elle ; le vol est joué en partant
 * de sa position précédente (technique FLIP), donc sans suivre le défilement.
 */
const perches = $$('[data-perch]');
if (perch && perches.length) {
  const scout = document.createElement('div');
  scout.className = 'scout';
  scout.setAttribute('aria-hidden', 'true');
  scout.append(perch.cloneNode(true));
  document.body.append(scout);
  const owl = scout.firstChild;
  owl.classList.remove('owl-live--perch');
  owl.removeAttribute('data-mood');
  awake.add(owl);
  const sleeper = $('.owl-live--sleep');
  const seen = new Map([[perch, true], [sleeper, false]]);
  let spot = null; // élément où elle est posée, 'corner', ou null si cachée
  let flight = null;

  const best = () => {
    if ([...seen.values()].some(Boolean) || document.documentElement.classList.contains('playing')) return null;
    let pick = 'corner'; let score = Infinity;
    for (const el of perches) {
      const { top } = el.getBoundingClientRect();
      if (top < 130 || top > innerHeight * .86) continue;
      const s = Math.abs(top - innerHeight * .38);
      if (s < score) { score = s; pick = el; }
    }
    return pick;
  };
  const settle = () => {
    const next = best();
    if (next === spot) return;
    const from = spot ? scout.getBoundingClientRect() : perch.getBoundingClientRect();
    spot = next;
    flight?.cancel();
    if (!next) { scout.classList.remove('is-on', 'is-flying'); return; }
    scout.classList.toggle('is-corner', next === 'corner');
    // Le coin est fixe ; un bloc est une position dans la page, ou dans son panneau collant.
    if (next === 'corner') { document.body.append(scout); scout.style.cssText = ''; } else {
      const b = next.getBoundingClientRect();
      const size = innerWidth < 800 ? 48 : 72;
      const home = next.closest('.win') ? next.parentElement : document.body;
      const o = home === document.body ? { left: 0, top: -scrollY } : home.getBoundingClientRect();
      scout.style.cssText = `left:${b.right - o.left - size - (innerWidth < 800 ? 20 : 48)}px;top:${b.top - o.top - size * .9}px`;
      if (home === document.body) document.body.append(scout); else next.append(scout);
      if (home !== document.body) scout.style.cssText = `right:48px;top:${-size * .9}px`;
    }
    const first = !scout.classList.contains('is-on');
    scout.classList.add('is-on');
    if (calm.matches) return;
    const to = scout.getBoundingClientRect();
    const dx = from.left - to.left;
    const dy = clamp(from.top - to.top, -innerHeight, innerHeight);
    scout.classList.add('is-flying');
    look(owl, Math.sign(-dx), 1);
    const far = Math.hypot(dx, dy);
    flight = scout.animate([
      { transform: `translate(${dx}px, ${dy}px)`, opacity: first ? 0 : 1 },
      { transform: `translate(${dx * .45}px, ${dy * .45 - 40 - far * .06}px)`, opacity: 1, offset: .5 },
      { transform: 'none' },
    ], { duration: clamp(380 + far * .7, 450, 1000), easing: 'cubic-bezier(.5, 0, .2, 1)' });
    flight.onfinish = () => { scout.classList.remove('is-flying'); look(owl, 0, 0); };
  };
  let wait = 0;
  const later = () => { clearTimeout(wait); wait = setTimeout(settle, 140); };
  addEventListener('scroll', later, { passive: true });
  addEventListener('resize', () => { spot = null; later(); });
  seen.forEach((_, el) => el && watch(el, (v) => { seen.set(el, v); later(); }, .2));
  // Un clic : elle sursaute et ferme les yeux de plaisir.
  scout.addEventListener('click', () => {
    if (calm.matches) return;
    owl.classList.add('is-blink');
    owl.animate([{ transform: 'none' }, { transform: 'translateY(-18px)' }, { transform: 'none' }], { duration: 420, easing: 'steps(6)' });
    setTimeout(() => owl.classList.remove('is-blink'), 500);
  });
}
