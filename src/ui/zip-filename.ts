/**
 * Templates de noms de fichier zip (Phase 3).
 *
 * L'utilisateur configure dans le mode Avancé un patron pour nommer le zip
 * d'export. Trois placeholders supportés :
 *
 * - `{guildName}` — nom du serveur Discord, slug-safe.
 * - `{date}`     — date ISO courte locale (`YYYY-MM-DD`).
 * - `{datetime}` — `YYYY-MM-DD_HHmm` (sans secondes — moins bruyant et
 *                  amplement suffisant pour les exports usuels).
 *
 * Défaut : `vespry-{guildName}` (équivalent du comportement historique en
 * dur, sans extension — `.zip` est ajouté automatiquement).
 *
 * Le module est PUR : zéro accès à `chrome.*` ou au DOM. La persistance du
 * template est gérée séparément (`loadZipTemplate` / `saveZipTemplate`)
 * pour pouvoir tester `renderTemplate` sans navigateur.
 */

/** Clé `chrome.storage.local` du template configuré par l'utilisateur. */
export const ZIP_TEMPLATE_STORAGE_KEY = 'vespry.zipTemplate';

/** Template par défaut — équivalent du comportement historique. */
export const DEFAULT_ZIP_TEMPLATE = 'vespry-{guildName}';

/** Contexte fourni au moteur de template. */
export interface ZipFilenameContext {
  guildName: string;
  /** Horodatage utilisé pour calculer `{date}` et `{datetime}`. */
  now: Date;
}

/**
 * Windows refuse certains noms même avec une extension. Le budget UTF-8
 * laisse de la place à .zip et au suffixe ajouté en cas de doublon.
 */
export function sanitizeFilename(name: string): string {
  const cleaned = name
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');
  const encoder = new TextEncoder();
  let length = 0;
  let base = '';
  for (const point of cleaned) {
    length += encoder.encode(point).byteLength;
    if (length > 200) break;
    base += point;
  }
  base = base.replace(/[. ]+$/, '') || 'export';
  if (/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(?:\.|$)/i.test(base)) return `_${base}`;
  return base;
}

/** Dernière vérification au point de téléchargement, y compris via le popup. */
export function normalizeZipFilename(name: string): string {
  return `${sanitizeFilename(name.trim().replace(/\.zip$/i, ''))}.zip`;
}

/** `YYYY-MM-DD` — heure locale (cohérent avec le ressenti utilisateur). */
function formatDate(d: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** `YYYY-MM-DD_HHmm`. */
function formatDateTime(d: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${formatDate(d)}_${pad(d.getHours())}${pad(d.getMinutes())}`;
}

/**
 * Résout un template en nom de fichier final (avec extension `.zip`).
 * Pure : pas d'effets de bord. Un template vide ou avec uniquement des
 * espaces retombe sur le défaut.
 *
 * Les placeholders inconnus sont laissés en l'état — préférable à un crash
 * silencieux ; l'utilisateur verra son `{xyz}` non résolu et corrigera.
 */
export function renderZipFilename(
  template: string,
  ctx: ZipFilenameContext,
): string {
  const t = template.trim() || DEFAULT_ZIP_TEMPLATE;
  const guild = sanitizeFilename(ctx.guildName);
  const date = formatDate(ctx.now);
  const datetime = formatDateTime(ctx.now);

  const resolved = t
    .replace(/\{guildName\}/g, guild)
    .replace(/\{date\}/g, date)
    .replace(/\{datetime\}/g, datetime);

  // `sanitizeFilename` sur la sortie complète : si l'utilisateur ajoute des
  // caractères interdits dans son template, on les nettoie une dernière fois.
  return normalizeZipFilename(resolved);
}

/** Interface minimale `chrome.storage.local`. */
export interface ZipTemplateStorage {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
}

/** Lit le template depuis storage. Renvoie `null` si non défini. */
export async function loadZipTemplate(
  storage: ZipTemplateStorage,
): Promise<string | null> {
  const r = await storage.get(ZIP_TEMPLATE_STORAGE_KEY);
  const raw = r[ZIP_TEMPLATE_STORAGE_KEY];
  return typeof raw === 'string' && raw.trim().length > 0 ? raw : null;
}

/**
 * Écrit le template dans storage. Passer `null` ou une chaîne vide supprime
 * la clé (l'app retombera sur `DEFAULT_ZIP_TEMPLATE`).
 */
export async function saveZipTemplate(
  storage: ZipTemplateStorage,
  template: string | null,
): Promise<void> {
  if (template === null || template.trim().length === 0) {
    await storage.remove(ZIP_TEMPLATE_STORAGE_KEY);
    return;
  }
  await storage.set({ [ZIP_TEMPLATE_STORAGE_KEY]: template });
}

/**
 * Nom du .zip d'une sauvegarde automatique : celui que l'utilisateur a réglé, plus la date s'il ne la porte pas, pour
 * que les archives d'un même serveur se rangent dans l'ordre.
 */
export async function backupZipName(
  storage: Parameters<typeof loadZipTemplate>[0], guildName: string, now = new Date(),
): Promise<string> {
  const template = await loadZipTemplate(storage).catch(() => null) ?? DEFAULT_ZIP_TEMPLATE;
  const name = renderZipFilename(template, { guildName, now }).replace(/\.zip$/i, '');
  return /\{(date|time)/.test(template) ? `${name}.zip` : `${name}-${now.toISOString().slice(0, 10)}.zip`;
}
