/**
 * Rapports de schéma — endpoint `/schema-report`.
 *
 * Reçoit un signal envoyé par l'extension (uniquement si l'utilisateur a
 * activé l'option opt-in « aider à détecter les évolutions Discord ») :
 *   { version, locale, fields[], errors[] }
 *
 * Aucun contenu de message ni jeton dans le payload — la vie privée de
 * l'utilisateur reste intacte. La signature `(version + champs triés)` sert
 * de clé d'idempotence : un cas déjà connu incrémente juste un compteur.
 *
 * Ce service n'ouvre AUCUN ticket et ne détient aucune clé GitHub : la veille
 * quotidienne (`scripts/discord-watch/`) lit `GET /schema-reports` et s'en charge.
 */
import { hmacSha256Hex } from './hmac';

/**
 * Payload du rapport. STRICTEMENT minimal pour respecter la vie privée :
 * - `version` : version Vespry (publique, lue dans le manifest)
 * - `locale` : langue du navigateur (anonyme)
 * - `fields` : noms de champs Discord (spec publique Discord API)
 *
 * Tout autre champ est ignoré silencieusement, et aucun contenu de message,
 * id, jeton, ou trace d'erreur ne transite jamais ici.
 */
export interface SchemaReportPayload {
  version: string;
  locale: string;
  fields: string[];
}

/** Valide la forme attendue. Tout champ supplémentaire est IGNORÉ. */
function isValidPayload(p: unknown): p is SchemaReportPayload {
  if (!p || typeof p !== 'object') return false;
  const o = p as Record<string, unknown>;
  return (
    typeof o.version === 'string'
    && o.version.length < 32
    && typeof o.locale === 'string'
    && o.locale.length < 16
    && Array.isArray(o.fields)
    && o.fields.length < 100
    && o.fields.every((f) => typeof f === 'string' && f.length < 64)
  );
}

/** Garde-fou : un nom de champ Discord est en `snake_case` ASCII pur. */
function sanitizeField(s: string): string | null {
  return /^[a-z][a-z0-9_]{0,63}$/.test(s) ? s : null;
}

/** Signature stable : hash de version + champs triés. */
async function signatureOf(p: SchemaReportPayload): Promise<string> {
  const canonical = `${p.version}|${[...p.fields].sort().join(',')}`;
  return (await hmacSha256Hex('vespry-schema', canonical)).slice(0, 16);
}

interface Env {
  DB: D1Database;
}

/** Crée la table si elle n'existe pas — schéma idempotent. */
async function ensureTable(db: D1Database): Promise<void> {
  await db.exec(
    'CREATE TABLE IF NOT EXISTS schema_reports ('
    + 'signature TEXT PRIMARY KEY, version TEXT NOT NULL, locale TEXT NOT NULL,'
    + ' fields TEXT NOT NULL, issue_url TEXT, count INTEGER NOT NULL DEFAULT 1,'
    + ' created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL)',
  );
}

/** Traite un POST /schema-report. */
export async function handleSchemaReport(req: Request, env: Env): Promise<Response> {
  const raw = (await req.json().catch(() => null)) as unknown;
  if (!isValidPayload(raw)) {
    return new Response(JSON.stringify({ error: 'invalid payload' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  // Garde-fou supplémentaire : on filtre chaque champ pour ne garder que
  // les noms en `snake_case` ASCII purs. Tout le reste est jeté.
  const sanitized: SchemaReportPayload = {
    version: raw.version,
    locale: raw.locale,
    fields: [...new Set(
      raw.fields.map(sanitizeField).filter((f): f is string => f !== null),
    )].sort(),
  };
  const payload = sanitized;
  if (payload.fields.length === 0) {
    return new Response(JSON.stringify({ ok: true, skipped: 'empty' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  await ensureTable(env.DB);
  const sig = await signatureOf(payload);
  const now = Date.now();

  const existing = await env.DB
    .prepare('SELECT signature FROM schema_reports WHERE signature = ?')
    .bind(sig)
    .first<{ signature: string }>();

  if (existing) {
    await env.DB
      .prepare('UPDATE schema_reports SET count = count + 1, last_seen = ? WHERE signature = ?')
      .bind(now, sig)
      .run();
    return new Response(JSON.stringify({ ok: true, deduped: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  await env.DB
    .prepare(
      'INSERT INTO schema_reports (signature, version, locale, fields, created_at, last_seen)'
      + ' VALUES (?, ?, ?, ?, ?, ?)',
    )
    .bind(
      sig,
      payload.version,
      payload.locale,
      JSON.stringify(payload.fields),
      now,
      now,
    )
    .run();

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Au-delà, un champ signalé ne dit plus rien de l'API actuelle. */
const REPORT_WINDOW_MS = 90 * 24 * 3_600_000;

/** GET /schema-reports : noms de champs signalés récemment, du plus au moins vu. */
export async function listReportedFields(env: Env, now = Date.now()): Promise<Response> {
  await ensureTable(env.DB);
  const { results } = await env.DB
    .prepare('SELECT fields, count FROM schema_reports WHERE last_seen > ? ORDER BY last_seen DESC LIMIT 500')
    .bind(now - REPORT_WINDOW_MS)
    .all<{ fields: string; count: number }>();
  const totals = new Map<string, number>();
  for (const row of results) {
    for (const field of JSON.parse(row.fields) as string[]) {
      totals.set(field, (totals.get(field) ?? 0) + row.count);
    }
  }
  const fields = [...totals]
    .map(([field, count]) => ({ field, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 100);
  return new Response(JSON.stringify({ fields }), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' },
  });
}
