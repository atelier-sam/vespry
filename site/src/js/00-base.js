/**
 * Comportements du site. Les fichiers de src/js/ sont mis bout à bout par
 * build.mjs, dans l'ordre de leur numéro : ils partagent donc une seule portée.
 * Aucune dépendance, aucun service tiers au chargement (Stripe n'arrive qu'au
 * clic sur un don). Sans ce script, la page reste complète : le HTML servi montre
 * l'export terminé, des liens vers tous les fichiers et toute la discussion.
 */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
document.documentElement.classList.add('js');

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const EASE = 'cubic-bezier(.23, 1, .32, 1)';
const store = { // le stockage peut être refusé (navigation privée) : jamais bloquant
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sans effet */ } },
};

// ---------------------------------------------------------------- menu de langue
const lang = $('.lang');
if (lang) {
  addEventListener('pointerdown', (e) => { if (!lang.contains(e.target)) lang.open = false; });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && lang.open) { lang.open = false; $('summary', lang).focus(); } });
}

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
  $$('[data-install]').forEach((a) => { a.href = ffUrl; a.dataset.umamiEvent = 'install-firefox'; });
}

// Pareil sous Chrome et ses cousins sur ordinateur (Brave, Vivaldi, Opera, Arc). Edge va à sa propre boutique.
const edgeUrl = document.documentElement.dataset.edge;
if (edgeUrl && /Edg\//.test(navigator.userAgent) && !/Mobile|Android/.test(navigator.userAgent)) {
  $$('[data-install]').forEach((a) => { a.href = edgeUrl; a.dataset.umamiEvent = 'install-edge'; });
}
const crUrl = document.documentElement.dataset.chrome;
if (crUrl && /Chrome\//.test(navigator.userAgent) && !/Edg\/|Mobile|Android/.test(navigator.userAgent)) {
  $$('[data-install]').forEach((a) => { a.href = crUrl; a.dataset.umamiEvent = 'install-chrome'; });
}

/** Appelle `fn(visible)` quand l'élément entre ou sort de l'écran. */
const watch = (el, fn, threshold = 0) => new IntersectionObserver((es) => fn(es.at(-1).isIntersecting), { threshold }).observe(el);

