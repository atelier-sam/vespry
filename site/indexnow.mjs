#!/usr/bin/env node
/**
 * Prévient Bing (et les moteurs IndexNow) que des pages ont changé, APRÈS une mise en ligne :
 *
 *   node indexnow.mjs            → toutes les pages du sitemap modifiées depuis 2 jours
 *   node indexnow.mjs --tout     → toutes les pages
 *
 * Portée : l'hôte vespry.atelier-sam.fr et lui seul. Le domaine principal n'est jamais envoyé ; la garde
 * ci-dessous refuse toute autre adresse, même si le sitemap en contenait une.
 */
const HOST = 'vespry.atelier-sam.fr';
const KEY = 'a08ecc467d603fb64a9587382dbe28c9';

const xml = await (await fetch(`https://${HOST}/sitemap.xml`)).text();
const since = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
const pages = [...xml.matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)/g)]
  .filter(([, , day]) => process.argv.includes('--tout') || day >= since)
  .map(([, url]) => url);
if (pages.some((u) => new URL(u).host !== HOST)) throw new Error('adresse hors du sous-domaine : rien envoyé');
if (!pages.length) { console.log('Aucune page modifiée.'); process.exit(0); }

const key = await fetch(`https://${HOST}/${KEY}.txt`);
if (!key.ok || (await key.text()).trim() !== KEY) throw new Error('clé IndexNow absente du site : mets le site en ligne d’abord');

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList: pages }),
});
console.log(`IndexNow : ${res.status} pour ${pages.length} page(s)`);
if (!res.ok) { console.error(await res.text()); process.exit(1); }
