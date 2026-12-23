/**
 * Seul code côté serveur du site : les vidéos par morceaux.
 *
 * Pourquoi : les fichiers statiques de Cloudflare ignorent l'en-tête `Range` (ils répondent 200 avec tout le
 * fichier, mesuré le 23/12/2026) et Safari, iPhone compris, refuse alors de lire une vidéo. Ne reçoit que
 * /video/* (`run_worker_first` dans wrangler.toml) : une panne ici ne peut pas toucher les pages.
 */
export function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!m || (m[1] === '' && m[2] === '')) return null;
  const start = m[1] === '' ? Math.max(0, size - Number(m[2])) : Number(m[1]);
  const end = m[1] === '' || m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  return start > end || start >= size ? 'invalid' : { start, end };
}

export default {
  async fetch(request, env) {
    const wanted = request.headers.get('range');
    const plain = new Request(request);
    plain.headers.delete('range');
    const res = await env.ASSETS.fetch(plain);
    if (res.status !== 200 || !/\.mp4$/.test(new URL(request.url).pathname)) return res;
    const headers = new Headers(res.headers);
    headers.set('accept-ranges', 'bytes');
    if (!wanted || request.method !== 'GET') return new Response(res.body, { status: 200, headers });
    const body = await res.arrayBuffer();
    const range = parseRange(wanted, body.byteLength);
    if (range === null) return new Response(body, { status: 200, headers });
    if (range === 'invalid') return new Response(null, { status: 416, headers: { 'content-range': `bytes */${body.byteLength}` } });
    headers.set('content-range', `bytes ${range.start}-${range.end}/${body.byteLength}`);
    headers.set('content-length', String(range.end - range.start + 1));
    return new Response(body.slice(range.start, range.end + 1), { status: 206, headers });
  },
};
