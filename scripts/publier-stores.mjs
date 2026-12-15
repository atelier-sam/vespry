#!/usr/bin/env node
/**
 * Envoie une version DÉJÀ bâtie aux stores, par leurs API officielles.
 *
 * Ne construit rien : prend les zips de `release/<version>/` (produits par
 * `build-artifacts.sh`) et refuse de partir si une empreinte ne correspond pas
 * à `SHA256SUMS`. Ce qui part est donc exactement ce qui a passé les portes.
 *
 * Usage :
 *   node scripts/publier-stores.mjs etat                      état dans chaque store
 *   node scripts/publier-stores.mjs firefox <version>         envoie à Firefox Add-ons
 *   node scripts/publier-stores.mjs firefox-fiche             nom et résumé de la fiche Firefox
 *   node scripts/publier-stores.mjs chrome <version>          envoie au Chrome Web Store
 *
 * Secrets lus dans l'environnement, jamais en argument :
 *   AMO_API_KEY, AMO_API_SECRET     clés d'API Firefox Add-ons
 *   CWS_SERVICE_ACCOUNT             JSON du compte de service Google
 */
import { createHash, createHmac, createSign, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const AMO = 'https://addons.mozilla.org/api/v5/addons';
const AMO_MODULE = 'vespry-discord-export';
const CWS = 'https://chromewebstore.googleapis.com';
// Identifiants publics (visibles dans l'adresse des fiches), pas des secrets.
const CWS_ELEMENT =
  'publishers/670d8c1b-123f-48e5-a885-4c15b2d8ad8d/items/fmlkibelgdmndpeafnjkcijdohphjcpb';
const DEPOT = 'https://github.com/atelier-sam/vespry';

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');

function secret(nom) {
  const valeur = process.env[nom];
  if (!valeur) throw new Error(`${nom} absent de l'environnement`);
  return valeur;
}

/** Zip d'une release, seulement si son empreinte est celle de SHA256SUMS. */
function paquet(version, nom) {
  const dossier = join(RACINE, 'release', version);
  const octets = readFileSync(join(dossier, nom));
  const empreinte = createHash('sha256').update(octets).digest('hex');
  const ligne = readFileSync(join(dossier, 'SHA256SUMS'), 'utf8')
    .split('\n')
    .find((l) => l.endsWith(`./${nom}`));
  if (!ligne?.startsWith(empreinte)) throw new Error(`${nom} : empreinte différente de SHA256SUMS`);
  return octets;
}

async function appeler(url, options) {
  const reponse = await fetch(url, options);
  const texte = await reponse.text();
  if (!reponse.ok) {
    throw new Error(`${options?.method ?? 'GET'} ${new URL(url).pathname} → ${reponse.status} ${texte.slice(0, 800)}`);
  }
  return texte ? JSON.parse(texte) : {};
}

// ─── Firefox Add-ons ────────────────────────────────────────────

/** Jeton signé neuf à CHAQUE appel : AMO refuse un `jti` déjà vu. */
function enTeteAmo() {
  const iat = Math.floor(Date.now() / 1000);
  const corps = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
    iss: secret('AMO_API_KEY'), jti: randomUUID(), iat, exp: iat + 240,
  })}`;
  const signature = createHmac('sha256', secret('AMO_API_SECRET')).update(corps).digest('base64url');
  return { Authorization: `JWT ${corps}.${signature}` };
}

const amo = (chemin, options = {}) =>
  appeler(`${AMO}${chemin}`, { ...options, headers: { ...options.headers, ...enTeteAmo() } });

const amoJson = (chemin, method, corps) =>
  amo(chemin, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });

async function firefox(version) {
  const zip = paquet(version, `vespry_discord_export-${version}.zip`);
  const source = paquet(version, `vespry-source-${version}.zip`);

  const formulaire = new FormData();
  formulaire.set('upload', new Blob([zip]), `vespry-${version}.zip`);
  formulaire.set('channel', 'listed');
  let envoi = await amo('/upload/', { method: 'POST', body: formulaire });
  console.log(`paquet envoyé (${envoi.uuid}), contrôle automatique…`);

  for (let i = 0; i < 60 && !envoi.processed; i++) {
    await attendre(5_000);
    envoi = await amo(`/upload/${envoi.uuid}/`);
  }
  if (!envoi.processed) throw new Error('contrôle automatique toujours en cours après 5 min');
  if (!envoi.valid) {
    const erreurs = (envoi.validation?.messages ?? []).filter((m) => m.type === 'error');
    throw new Error(`paquet refusé : ${JSON.stringify(erreurs.map((m) => m.message))}`);
  }

  const cree = await amoJson(`/addon/${AMO_MODULE}/versions/`, 'POST', {
    upload: envoi.uuid,
    release_notes: { 'en-US': `Full release notes: ${DEPOT}/releases/tag/v${version}` },
    approval_notes:
      `The source zip attached to this version is the exact tree the package was built from `
      + `(tag v${version} of ${DEPOT}). Build: npm ci && npm run build:firefox. No remote code.`,
  });
  console.log(`version ${cree.version} créée (${cree.id})`);

  // Le code source ne passe qu'en multipart, donc dans un second appel.
  const avecSource = new FormData();
  avecSource.set('source', new Blob([source]), `vespry-source-${version}.zip`);
  const finale = await amo(`/addon/${AMO_MODULE}/versions/${cree.id}/`, { method: 'PATCH', body: avecSource });
  console.log(`code source joint : ${finale.source ? 'oui' : 'NON'} ; état du fichier : ${finale.file?.status}`);
}

/** Langue de `public/_locales` → code de langue d'AMO. */
const LANGUES_AMO = {
  en: 'en-US', fr: 'fr', de: 'de', es: 'es-ES', it: 'it', pt_BR: 'pt-BR', pt_PT: 'pt-PT', nl: 'nl',
  pl: 'pl', fi: 'fi', tr: 'tr', ru: 'ru', ja: 'ja', ko: 'ko', zh_CN: 'zh-CN',
};

/**
 * Aligne le nom de la fiche sur celui du paquet (`public/_locales`), dans les
 * langues que la fiche sert déjà. Le résumé reste propre à AMO (250
 * caractères, contre 132 dans le manifeste) : seul l'anglais est posé ici.
 */
async function firefoxFiche() {
  const fiche = await amo(`/addon/${AMO_MODULE}/`);
  const name = {};
  for (const [dossier, langue] of Object.entries(LANGUES_AMO)) {
    if (!(langue in fiche.summary)) continue;
    const messages = JSON.parse(readFileSync(join(RACINE, 'public', '_locales', dossier, 'messages.json'), 'utf8'));
    name[langue] = messages.extName.message;
  }
  const summary = { 'en-US': readFileSync(join(RACINE, 'docs/publishing/listing/firefox-summary.en.txt'), 'utf8').trim() };
  const apres = await amoJson(`/addon/${AMO_MODULE}/`, 'PATCH', { name, summary });
  for (const [langue, nom] of Object.entries(apres.name)) console.log(`${langue} : ${nom}`);
  console.log(`résumé en-US : ${apres.summary['en-US']}`);
}

// ─── Chrome Web Store ───────────────────────────────────────────

async function enTeteCws() {
  const compte = JSON.parse(secret('CWS_SERVICE_ACCOUNT'));
  const iat = Math.floor(Date.now() / 1000);
  const corps = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: compte.client_email,
    scope: 'https://www.googleapis.com/auth/chromewebstore',
    aud: 'https://oauth2.googleapis.com/token',
    iat,
    exp: iat + 3_600,
  })}`;
  const signature = createSign('RSA-SHA256').update(corps).sign(compte.private_key, 'base64url');
  const { access_token: jeton } = await appeler('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${corps}.${signature}`,
    }),
  });
  return { Authorization: `Bearer ${jeton}` };
}

async function chrome(version) {
  const zip = paquet(version, `vespry-${version}.zip`);
  const headers = await enTeteCws();
  const envoi = await appeler(`${CWS}/upload/v2/${CWS_ELEMENT}:upload`, { method: 'POST', headers, body: zip });
  console.log(`envoi : ${JSON.stringify(envoi)}`);
  let etat = envoi.uploadState;
  for (let i = 0; i < 24 && etat === 'IN_PROGRESS'; i++) {
    await attendre(5_000);
    etat = (await appeler(`${CWS}/v2/${CWS_ELEMENT}:fetchStatus`, { headers })).lastAsyncUploadState;
  }
  if (etat !== 'SUCCEEDED') throw new Error(`paquet non accepté par Chrome : ${etat}`);
  const publication = await appeler(`${CWS}/v2/${CWS_ELEMENT}:publish`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}',
  });
  console.log(`soumission : ${JSON.stringify(publication)}`);
}

// ─── État ───────────────────────────────────────────────────────

async function etat() {
  if (process.env.AMO_API_KEY) {
    const { results } = await amo(`/addon/${AMO_MODULE}/versions/?filter=all_with_unlisted`);
    for (const v of results.slice(0, 3)) console.log(`firefox ${v.version} : ${v.file.status}`);
  } else console.log('firefox : clés absentes');
  if (process.env.CWS_SERVICE_ACCOUNT) {
    const reponse = await appeler(`${CWS}/v2/${CWS_ELEMENT}:fetchStatus`, { headers: await enTeteCws() });
    console.log(`chrome : ${JSON.stringify(reponse)}`);
  } else console.log('chrome : compte de service absent');
}

const [commande, version] = process.argv.slice(2);
const COMMANDES = { etat, firefox, 'firefox-fiche': firefoxFiche, chrome };
const avecVersion = commande === 'firefox' || commande === 'chrome';
if (!COMMANDES[commande] || (avecVersion && !/^\d+\.\d+\.\d+$/.test(version ?? ''))) {
  console.error('usage : publier-stores.mjs etat | firefox <version> | firefox-fiche | chrome <version>');
  process.exit(2);
}
try {
  await COMMANDES[commande](version);
} catch (erreur) {
  console.error(`✗ ${erreur.message}`);
  process.exit(1);
}
