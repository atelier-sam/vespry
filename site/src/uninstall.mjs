/**
 * Page ouverte après une désinstallation : une question facultative et deux portes (Discord, GitHub).
 * Rien n'est envoyé tant que la personne n'a pas cliqué sur une réponse.
 */
const COPY = {
  en: {
    title: 'Vespry is uninstalled', lead: 'One question, only if you want to answer it: why are you leaving?',
    reasons: { broken: 'Something did not work', missing: 'A feature is missing', complicated: 'Too complicated', risk: 'Worried about my Discord account', done: 'I got what I needed', other: 'Another reason' },
    sent: 'Thank you, noted.', failed: 'It could not be sent. You can tell us on Discord instead.',
    more: 'Want to say more, or get help?', privacy: 'Only your choice, the Vespry version and the language of this page are kept.',
  },
  fr: {
    title: 'Vespry est désinstallé', lead: 'Une seule question, et seulement si tu veux y répondre : pourquoi tu pars ?',
    reasons: { broken: 'Quelque chose n’a pas marché', missing: 'Il manque une fonction', complicated: 'Trop compliqué', risk: 'Peur pour mon compte Discord', done: 'J’ai eu ce qu’il me fallait', other: 'Une autre raison' },
    sent: 'Merci, c’est noté.', failed: 'L’envoi a échoué. Tu peux nous le dire sur Discord.',
    more: 'Envie d’en dire plus, ou besoin d’aide ?', privacy: 'Seuls ton choix, la version de Vespry et la langue de cette page sont gardés.',
  },
};

export function uninstallBody(l, { DISCORD, GITHUB }) {
  const c = COPY[l];
  return {
    title: `${c.title} | Vespry`,
    desc: c.lead,
    inner: `<div class="prose"><h1>${c.title}</h1><p>${c.lead}</p>
<div id="reasons" style="display:flex;flex-wrap:wrap;gap:10px">${Object.entries(c.reasons).map(([k, v]) => `<button type="button" class="btn btn--ghost" data-reason="${k}">${v}</button>`).join('')}</div>
<p id="answer" role="status" data-sent="${c.sent}" data-failed="${c.failed}"></p>
<p>${c.more} <a href="${DISCORD}">Discord</a> · <a href="${GITHUB}/issues">GitHub</a></p>
<p><small>${c.privacy}</small></p></div>
<script>
document.getElementById('reasons').addEventListener('click', async (e) => {
  const reason = e.target.dataset.reason;
  if (!reason) return;
  const box = document.getElementById('reasons'), out = document.getElementById('answer');
  box.hidden = true; box.style.display = 'none';
  const version = new URLSearchParams(location.hash.slice(1)).get('v') || '';
  const res = await fetch('/api/uninstall', { method: 'POST', body: JSON.stringify({ reason, version, lang: '${l}' }) }).catch(() => null);
  out.textContent = res && res.ok ? out.dataset.sent : out.dataset.failed;
});
</script>`,
  };
}
