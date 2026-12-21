// ---------------------------------------------------------------- page de soutien
/*
 * Le paiement se fait dans la page : Stripe affiche son formulaire à la place du
 * nôtre. Son script n'est chargé qu'au clic, pour que lire cette page ne
 * contacte personne. La carte est saisie chez Stripe, jamais ici.
 */
const give = $('[data-give]');
if (give) {
  const S = JSON.parse(give.dataset.strings);
  const form = $('form', give);
  const slot = $('[data-slot]', give);
  const error = $('[data-error]', give);
  const submit = $('[type="submit"]', form);
  const custom = form.elements.custom;
  const wallOf = $('[data-wall]');
  const locale = document.documentElement.lang;
  const eur = (cents) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
  const lantern = $('.lantern');

  const cents = () => {
    const picked = form.elements.amount.value;
    if (picked !== 'custom') return Number(picked) * 100;
    const t = custom.value.replace(/[\s€]/g, '').replace(',', '.');
    return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : NaN;
  };
  const refresh = () => {
    const c = cents();
    const ok = c >= 100 && c <= 100000;
    $('[data-custom]', form).hidden = form.elements.amount.value !== 'custom';
    $('[data-named]', form).hidden = !form.elements.public.checked;
    submit.textContent = ok ? S.give.replace('{a}', eur(c)) : S.pick;
    // La lanterne de la chouette éclaire davantage quand le montant monte.
    lantern?.style.setProperty('--glow', String(ok ? clamp(.7 + Math.log10(c / 100) * .55, .7, 1.9) : .5));
    return ok ? c : 0;
  };
  form.addEventListener('input', () => { error.textContent = ''; refresh(); });
  form.addEventListener('change', (e) => { refresh(); if (e.target.name === 'amount' && e.target.value === 'custom') custom.focus(); });
  const asked = new URLSearchParams(location.search).get('amount');
  if (asked && /^\d{1,4}$/.test(asked)) {
    const radio = $$('[name="amount"]', form).find((r) => r.value === asked);
    if (radio) radio.checked = true; else { form.elements.amount.value = 'custom'; custom.value = asked; }
  }
  refresh();

  const stripeJs = () => new Promise((ok, ko) => {
    if (window.Stripe) { ok(); return; }
    const s = document.createElement('script');
    s.src = 'https://js.stripe.com/v3/';
    s.onload = () => ok();
    s.onerror = () => { s.remove(); ko(new Error('stripe.js')); };
    document.head.append(s);
  });
  let checkout = null;
  const show = (step) => { give.dataset.step = step; };
  const close = () => { checkout?.destroy(); checkout = null; show('form'); submit.disabled = false; refresh(); };
  const thanks = () => {
    checkout?.destroy(); checkout = null;
    show('done');
    window.umami?.track('donate'); // le fait seul : ni montant ni nom
    lantern?.style.setProperty('--glow', '2.2');
    $('[data-done]', give).focus({ preventScroll: true });
    // Le soutien est inscrit quand Stripe prévient le service : quelques secondes.
    [2500, 7000].forEach((t) => setTimeout(feed, t));
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const amountCents = refresh();
    if (!amountCents) { error.textContent = S.range; custom.focus(); return; }
    submit.disabled = true;
    submit.textContent = S.wait;
    error.textContent = '';
    const open = form.elements.public.checked;
    try {
      const [res] = await Promise.all([
        fetch(`${give.dataset.api}/checkout`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amountCents, isPublic: open, donorName: open ? form.elements.name.value : null, message: open ? form.elements.message.value : null,
            project: 'vespry', embedded: true, locale, returnUrl: location.origin + location.pathname }),
        }),
        stripeJs(),
      ]);
      const { clientSecret } = await res.json();
      if (!clientSecret) throw new Error(`checkout ${res.status}`);
      const stripe = window.Stripe(give.dataset.key);
      const create = (stripe.createEmbeddedCheckoutPage ?? stripe.initEmbeddedCheckout).bind(stripe);
      checkout = await create({ clientSecret, onComplete: thanks });
      $('[data-sum]', give).textContent = S.sum.replace('{a}', eur(amountCents));
      show('pay');
      slot.textContent = '';
      checkout.mount(slot);
      give.scrollIntoView({ block: 'nearest' });
    } catch (err) {
      console.warn('[vespry] paiement', err);
      close();
      error.textContent = S.fail;
    }
  });
  $('[data-back]', give).addEventListener('click', close);
  $('[data-more]', give).addEventListener('click', close);
  const state = new URLSearchParams(location.search).get('donation');

  // ---- mur réel, lu dans le service de dons ; en cas de panne, la page reste entière.
  const text = (tag, cls, value) => { const el = document.createElement(tag); if (cls) el.className = cls; el.textContent = value; return el; };
  async function feed() {
    let data;
    try { data = await (await fetch(`${give.dataset.api}/donors`)).json(); } catch { return; }
    const { total, recent, nextMilestone: next } = data;
    const tiers = $$('[data-tier]', wallOf);
    const at = tiers.map((t) => Number(t.dataset.tier));
    tiers.forEach((t, i) => {
      t.classList.toggle('is-lit', total >= at[i]);
      t.classList.toggle('is-next', next?.seq === at[i]);
      const from = i ? at[i - 1] : 0;
      t.style.setProperty('--p', String(clamp((total - from) / (at[i] - from), 0, 1)));
    });
    $('[data-total]', wallOf).textContent = total === 0 ? S.none : total === 1 ? S.one : S.many.replace('{n}', new Intl.NumberFormat(locale).format(total));
    const name = next && $(`[data-tier="${next.seq}"] b`, wallOf)?.textContent;
    $('[data-next]', wallOf).textContent = !next ? '' : total === 0 ? S.first.replace('{t}', name) : (next.remaining === 1 ? S.left1 : S.left).replace('{n}', next.remaining).replace('{t}', name);
    const list = $('[data-list]', wallOf);
    list.replaceChildren(...recent.map((d) => {
      const li = document.createElement('li');
      li.append(text('b', '', d.name ?? S.anon), text('time', '', new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(d.createdAt)));
      if (d.message) li.append(text('p', '', d.message));
      return li;
    }));
    list.hidden = !recent.length;
  }
  feed();
  if (state === 'ok') { thanks(); history.replaceState(null, '', location.pathname); }
}
