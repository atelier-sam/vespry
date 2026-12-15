#!/usr/bin/env node
/**
 * Veille Discord — prévient par un ticket GitHub quand une évolution de
 * Discord peut casser Vespry ou lui faire manquer quelque chose.
 *
 *   node scripts/discord-watch/watch.mjs            compare et affiche (aucun ticket)
 *   node scripts/discord-watch/watch.mjs --issue    ouvre un ticket pour les écarts nouveaux
 *   node scripts/discord-watch/watch.mjs --accept   écrit l'état actuel dans known.json
 *
 * Joué chaque jour par `.github/workflows/discord-watch.yml`. Ne se connecte
 * jamais à Discord : description publique de l'API, fichiers publics du client
 * web, et champs signalés au service Vespry.
 *
 * Une source illisible n'est JAMAIS prise pour une rupture : elle est ignorée,
 * les autres sont comparées, et l'exécution finit en échec.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { clientChanges, compareSpec, issueFor, knownIds, missingMarks, reportChanges, snapshot } from './compare.mjs';

const KNOWN = new URL('known.json', import.meta.url);
const SPEC = 'https://raw.githubusercontent.com/discord/discord-api-spec/main/specs/openapi.json';
const REPORTS = 'https://vespry-donors.sam-muselet.workers.dev/schema-reports';
const LABEL = 'discord-watch';
const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36';

async function read(url, headers = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(60_000) });
      if (res.ok) return await res.text();
      throw new Error(`HTTP ${res.status}`);
    } catch (error) {
      if (attempt === 3) throw new Error(`${url} : ${error.message}`);
      await new Promise((r) => setTimeout(r, attempt * 5_000));
    }
  }
}

/** Client web : le gros paquet d'abord, les autres seulement si une marque manque. */
async function readClient() {
  const html = await read('https://discord.com/app', { 'User-Agent': BROWSER });
  const scripts = [...new Set([...html.matchAll(/\/assets\/[\w.-]+\.js/g)].map((m) => m[0]))];
  const build = html.match(/"BUILD_NUMBER":\s*"?(\d+)/)?.[1];
  // Sans ces deux repères ce n'est pas la page du client (contrôle anti-robot, panne) : illisible, pas cassé.
  if (!build || scripts.length < 5) throw new Error('https://discord.com/app : page du client non reconnue');
  scripts.sort((a, b) => Number(b.startsWith('/assets/web.')) - Number(a.startsWith('/assets/web.')));
  let missing = missingMarks([]);
  for (let i = 0; i < scripts.length && missing.length; i += i ? 16 : 1) {
    const batch = scripts.slice(i, i ? i + 16 : 1);
    missing = missingMarks(await Promise.all(batch.map((s) => read(`https://discord.com${s}`, { 'User-Agent': BROWSER }))), missing);
  }
  return { build, changes: clientChanges(missing) };
}

/** v9 est la version appelée par le repli `fetch` du pont. */
async function isApiVersionRetired() {
  const res = await fetch('https://discord.com/api/v9/gateway', { headers: { 'User-Agent': BROWSER }, signal: AbortSignal.timeout(60_000) });
  if (res.ok) return false;
  if ([400, 404, 410].includes(res.status)) return true;
  throw new Error(`https://discord.com/api/v9/gateway : HTTP ${res.status}`);
}

/** Les deux exécutions précédentes ont-elles déjà échoué ? Une veille aveugle doit se dire. */
async function blindForDays() {
  const { workflow_runs: runs } = await github('/actions/workflows/discord-watch.yml/runs?status=completed&per_page=2');
  return runs.length === 2 && runs.every((run) => run.conclusion === 'failure');
}

async function github(path, options = {}) {
  const res = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'vespry-discord-watch' },
  });
  if (!res.ok) throw new Error(`GitHub ${path} : HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.status === 204 ? null : res.json();
}

const post = (path, body, method = 'POST') => github(path, { method, body: JSON.stringify(body) });

async function openIssue(changes, sources) {
  const past = [];
  for (let page = 1; ; page++) {
    const batch = await github(`/issues?labels=${LABEL}&state=all&per_page=100&page=${page}`);
    past.push(...batch);
    if (batch.length < 100) break;
  }
  const seen = knownIds(past.map((issue) => issue.body));
  const fresh = changes.filter((c) => !seen.has(c.id));
  if (!fresh.length) return console.log('Écarts déjà signalés : aucun ticket ouvert.');

  // Les signalements viennent d'un point d'entrée public : un seul ticket ouvert
  // à la fois, complété sur place, pour que personne ne puisse en ouvrir à la chaîne.
  const reported = fresh.filter((c) => c.id.startsWith('report:'));
  const observed = fresh.filter((c) => !c.id.startsWith('report:'));
  const openReport = past.find((issue) => issue.state === 'open' && issue.body?.includes('<!-- discord-watch: report:'));
  if (reported.length && openReport) {
    const { body } = issueFor(changes.filter((c) => c.id.startsWith('report:')), sources);
    await post(`/issues/${openReport.number}`, { body }, 'PATCH');
    console.log(`Ticket complété : ${openReport.html_url}`);
  }
  for (const group of [observed, openReport ? [] : reported]) {
    if (!group.length) continue;
    const issue = await post('/issues', { ...issueFor(group, sources), labels: [LABEL] });
    console.log(`Ticket ouvert : ${issue.html_url}`);
  }
}

const args = new Set(process.argv.slice(2));
const known = JSON.parse(await readFile(KNOWN, 'utf8').catch(() => '{"enums":{},"fields":{},"routes":{}}'));
const failures = [];
const attempt = async (job) => {
  try {
    return await job();
  } catch (error) {
    failures.push(error.message);
    return null;
  }
};

const raw = await attempt(() => read(SPEC));
const current = raw && snapshot(JSON.parse(raw));
if (args.has('--accept')) {
  if (!current) throw new Error(failures.join('\n'));
  await writeFile(KNOWN, `${JSON.stringify(current, null, 2)}\n`);
  console.log('known.json mis à jour.');
} else {
  const client = await attempt(readClient);
  const retired = await attempt(isApiVersionRetired);
  const reports = await attempt(async () => JSON.parse(await read(REPORTS)).fields);
  const changes = [
    ...(current ? compareSpec(known, current) : []),
    ...(client?.changes ?? []),
    ...(retired ? [{ id: 'api:v9:retired', level: 'break', text: 'Discord no longer answers on API v9, used by the `fetch` fallback of `src/content/rest-bridge.ts`.' }] : []),
    ...(reports ? reportChanges(reports, known) : []),
    ...(args.has('--issue') && failures.length && await blindForDays() ? [{ id: `blind:${new Date().toISOString().slice(0, 7)}`, level: 'break', text: `The watch has not been able to read a source for three runs: ${failures.join(' ; ')}.` }] : []),
    // Essai de la chaîne complète, lancé à la main depuis l'onglet Actions.
    ...(process.env.WATCH_PROBE === 'true' ? [{ id: `probe:${Date.now()}`, level: 'new', text: 'This is a test of the watch. Nothing changed on Discord.' }] : []),
  ];
  console.log(`API : ${current ? 'lue' : 'ILLISIBLE'} ; client web : ${client ? `build ${client.build}` : 'ILLISIBLE'} ; signalements : ${reports ? reports.length : 'ILLISIBLES'}`);
  for (const c of changes) console.log(`${c.level === 'break' ? '✗' : '+'} ${c.text}`);
  if (!changes.length) console.log('Aucun écart avec known.json.');
  if (args.has('--issue') && changes.length) {
    await openIssue(changes, { spec: current && 'main', build: client?.build });
  }
  if (failures.length) {
    console.error(`Sources illisibles :\n${failures.join('\n')}`);
    process.exitCode = 1;
  }
}
