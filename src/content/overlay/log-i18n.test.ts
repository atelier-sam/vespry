/**
 * Journal d'export traduit (08/11/2026).
 *
 * En refaisant les captures du store, on a vu que le journal affiché à
 * l'utilisateur était écrit en français pour les 15 langues
 * (`${clock()}  ✗ session Discord perdue`…). Trois gardes :
 *
 *  1. SOURCE — `controller.ts` ne contient plus aucune ligne de journal en dur :
 *     tout passe par `journal('log.…')`, seul appelant de `clock()`.
 *  2. LANGUES — les lignes qui portent un nom de salon restent masquables par
 *     le rapport de bug (`ReportRedactor`) dans chacune des 15 langues, sans
 *     rien masquer d'autre.
 *  3. BOUT EN BOUT — un vrai ménage écrit ses lignes dans la langue de
 *     l'interface (anglais, français, japonais).
 *
 * Chaque garde a son contrôle positif : une source fautive la fait rougir.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { IDBFactory } from 'fake-indexeddb';
import * as ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReportRedactor } from '../../diagnostics';
import { stopKey, type CleanupStop } from '../../engine/cleanup-types';

vi.mock('../../version', () => ({ GITHUB_REPO: 'atelier-sam/vespry', getVersion: () => '1.1.0' }));

const LOCALES_DIR = join(__dirname, '..', '..', 'locales');
const CONTROLLER = join(__dirname, 'controller.ts');
type Dict = Record<string, string>;
const load = (f: string): Dict => JSON.parse(readFileSync(join(LOCALES_DIR, f), 'utf8')) as Dict;
const EN = load('en.json');
const LOCALE_FILES = readdirSync(LOCALES_DIR).filter((f) => f.endsWith('.json'));

// ───────────────────────── 1. Garde source ─────────────────────────

/**
 * Cherche dans une source TypeScript tout ce qui contourne `journal()`.
 * AST et non regex : les commentaires, les chaînes multi-lignes et les
 * gabarits imbriqués ne la trompent pas.
 */
function findJournalViolations(source: string, knownKeys: ReadonlySet<string>): string[] {
  const sf = ts.createSourceFile('controller.ts', source, ts.ScriptTarget.Latest, true);
  const out: string[] = [];
  const at = (n: ts.Node): string => `ligne ${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`;
  const callee = (c: ts.CallExpression): string | null =>
    ts.isIdentifier(c.expression) ? c.expression.text : null;
  const insideFunction = (n: ts.Node, name: string): boolean => {
    for (let p: ts.Node | undefined = n.parent; p; p = p.parent) {
      if (ts.isFunctionDeclaration(p) && p.name?.text === name) return true;
    }
    return false;
  };
  const hasLetters = (s: string): boolean => /\p{L}/u.test(s);
  const containsClock = (n: ts.Node): boolean => {
    let found = false;
    const walk = (x: ts.Node): void => {
      if (ts.isCallExpression(x) && callee(x) === 'clock') found = true;
      ts.forEachChild(x, walk);
    };
    walk(n);
    return found;
  };
  /** Clés littérales d'un argument : `'log.x'` ou `cond ? 'log.a' : 'log.b'`. */
  const literalKeys = (e: ts.Expression | undefined): string[] | null => {
    if (!e) return null;
    if (ts.isStringLiteralLike(e)) return [e.text];
    if (ts.isConditionalExpression(e)) {
      const a = literalKeys(e.whenTrue);
      const b = literalKeys(e.whenFalse);
      return a && b ? [...a, ...b] : null;
    }
    return null;
  };

  const visit = (n: ts.Node): void => {
    if (ts.isCallExpression(n)) {
      const name = callee(n);
      if (name === 'clock' && !insideFunction(n, 'journal')) {
        out.push(`${at(n)} : clock() appelé hors de journal()`);
      }
      if (name === 'journal') {
        const keys = literalKeys(n.arguments[0]);
        if (!keys) out.push(`${at(n)} : journal() sans clé littérale`);
        else for (const k of keys) if (!knownKeys.has(k)) out.push(`${at(n)} : clé de journal inconnue « ${k} »`);
      }
      if (name === 't') {
        const first = n.arguments[0];
        // Clé construite (`stop.${kind}`, table de clés) : vérifiée à part.
        if (first && ts.isStringLiteralLike(first) && !knownKeys.has(first.text)) {
          out.push(`${at(n)} : clé t() inconnue « ${first.text} »`);
        }
      }
      if (name === 'pushLog') {
        const line = n.arguments[1];
        const ok = line && ts.isCallExpression(line) && ['journal', 'formatLog'].includes(callee(line) ?? '');
        if (!ok) out.push(`${at(n)} : pushLog() reçoit autre chose qu'une ligne de journal()`);
      }
    }
    // La règle d'origine : `${clock()}  <texte en dur>` en lettres.
    if (ts.isTemplateExpression(n) && containsClock(n)) {
      const pieces = [n.head.text, ...n.templateSpans.map((s) => s.literal.text)];
      if (pieces.some(hasLetters)) out.push(`${at(n)} : texte en dur après clock() : ${JSON.stringify(pieces.join('…'))}`);
    }
    // Journal d'une tâche reconstruite : `log: [ … ]` ne porte que des journal().
    if (ts.isPropertyAssignment(n) && ts.isIdentifier(n.name) && n.name.text === 'log'
      && ts.isArrayLiteralExpression(n.initializer)) {
      for (const el of n.initializer.elements) {
        if (!(ts.isCallExpression(el) && callee(el) === 'journal')) {
          out.push(`${at(el)} : élément de log: [...] qui n'est pas un journal()`);
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

const KNOWN = new Set(Object.keys(EN));

describe('journal d\'export : aucune ligne en dur dans controller.ts', () => {
  const source = readFileSync(CONTROLLER, 'utf8');

  it('la source réelle est propre', () => {
    expect(findJournalViolations(source, KNOWN)).toEqual([]);
  });

  it('le journal commun et le guichet des ménages aussi', () => {
    for (const f of ['journal.ts', 'cleanup-desk.ts']) {
      // `journal()` et `t()` reçoivent leur clé en paramètre dans `journal.ts` : seul le reste y est vérifié.
      expect(findJournalViolations(readFileSync(join(__dirname, f), 'utf8'), KNOWN), f).toEqual([]);
    }
  });

  it('chaque raison de pause et chaque refus d\'un ménage a son texte', () => {
    for (const s of ['user', 'interrupted', 'index', 'errors', 'account']) {
      expect(stopKey(s as CleanupStop)).toBe(`cleanup.stop.${s}`);
      expect(KNOWN.has(`cleanup.stop.${s}`), s).toBe(true);
    }
    expect(stopKey('refused')).toBe('stop.refused');
    for (const e of ['no-session', 'scope', 'dates', 'keyword', 'replacement', 'not-found', 'state', 'account', 'storage']) {
      expect(KNOWN.has(`cleanup.error.${e}`), e).toBe(true);
    }
  });

  it('la garde ne passe pas à vide : controller.ts porte bien une quinzaine de lignes de journal', () => {
    expect((source.match(/\bjournal\(/g) ?? []).length).toBeGreaterThanOrEqual(15);
  });

  describe('contrôle positif : chaque dérive rougit', () => {
    const wrap = (body: string): string =>
      `function journal(key: string) { return \`\${clock()}  \${t(key)}\`; }\n${body}`;

    it('la source saine passe', () => {
      expect(findJournalViolations(wrap("pushLog(l, journal('log.batch'));"), KNOWN)).toEqual([]);
      expect(findJournalViolations(wrap("pushLog(l, journal(x ? 'log.batch' : 'log.error'));"), KNOWN)).toEqual([]);
    });

    it('une ligne `${clock()}  texte` réintroduite est refusée (trois façons de la voir)', () => {
      const bad = wrap('pushLog(item.log, `${clock()}  ✗ session Discord perdue`);');
      const v = findJournalViolations(bad, KNOWN);
      expect(v.some((m) => m.includes('clock() appelé hors de journal()'))).toBe(true);
      expect(v.some((m) => m.includes('texte en dur après clock()'))).toBe(true);
      expect(v.some((m) => m.includes('pushLog()'))).toBe(true);
    });

    it('un texte en dur qui suit une interpolation est vu aussi', () => {
      const bad = wrap('const x = `${clock()}  ${a} échec`;');
      expect(findJournalViolations(bad, KNOWN).some((m) => m.includes('texte en dur'))).toBe(true);
    });

    it('un pushLog avec une chaîne brute, une clé inconnue ou une clé calculée est refusé', () => {
      expect(findJournalViolations(wrap("pushLog(l, 'terminé');"), KNOWN)).not.toEqual([]);
      expect(findJournalViolations(wrap("pushLog(l, journal('log.n_existe_pas'));"), KNOWN)).not.toEqual([]);
      expect(findJournalViolations(wrap('pushLog(l, journal(k));'), KNOWN)).not.toEqual([]);
      expect(findJournalViolations(wrap("const s = t('log.n_existe_pas');"), KNOWN)).not.toEqual([]);
    });

    it('un journal initial `log: [ … ]` en dur est refusé', () => {
      expect(findJournalViolations(wrap("const q = { log: [`${stamp}  ↻ repris`] };"), KNOWN)).not.toEqual([]);
      expect(findJournalViolations(wrap("const q = { log: [journal('log.resumed')] };"), KNOWN)).toEqual([]);
    });

    it('un commentaire ou une chaîne qui parle de clock() ne déclenche rien', () => {
      const src = wrap("// ${clock()}  texte en dur dans un commentaire\nconst s = 'clock()';");
      expect(findJournalViolations(src, KNOWN)).toEqual([]);
    });
  });

  it('les clés construites existent : stop.<raison> (6 raisons) et le libellé de chaque type de média', () => {
    for (const k of ['auth', 'refused', 'blocked', 'rate-limited', 'no-tab', 'no-client']) {
      expect(KNOWN.has(`stop.${k}`), `stop.${k}`).toBe(true);
    }
    // Table KIND_LABEL_KEY : lue dans la source, valeurs vérifiées une à une.
    const sf = ts.createSourceFile('controller.ts', source, ts.ScriptTarget.Latest, true);
    const values: string[] = [];
    const walk = (n: ts.Node): void => {
      if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === 'KIND_LABEL_KEY'
        && n.initializer && ts.isObjectLiteralExpression(n.initializer)) {
        for (const p of n.initializer.properties) {
          if (ts.isPropertyAssignment(p) && ts.isStringLiteralLike(p.initializer)) values.push(p.initializer.text);
        }
      }
      ts.forEachChild(n, walk);
    };
    walk(sf);
    expect(values).toHaveLength(6); // image, video, audio, file, emoji, avatar (Record<AssetKind>, tsc)
    for (const v of values) expect(KNOWN.has(v), v).toBe(true);
  });
});

// ──────────────── 2. Masquage du rapport, dans chaque langue ────────────────

const interpolate = (tpl: string, params: Record<string, string | number>): string =>
  tpl.replace(/\{(\w+)\}/g, (_m, k: string) => String(params[k] ?? `{${k}}`));

/** Les lignes de journal qui portent un nom de salon (formatLog, salon fermé d'un ménage). */
const CHANNEL_LINES: [key: string, params: Record<string, string | number>][] = [
  ['log.channel_start', {}],
  ['log.batch', { count: 100 }],
  ['log.media', { kind: 'Images', count: 12 }],
  ['log.channel_done', { total: 2 }],
  ['log.cleanup_channel_closed', {}],
];

describe('rapport de bug : le nom du salon est masqué dans chaque langue', () => {
  const CHANNEL = 'Mon fil de discussion';
  for (const f of LOCALE_FILES) {
    it(f, () => {
      const dict = load(f);
      for (const [key, params] of CHANNEL_LINES) {
        const raw = `16:12:22  ${interpolate(dict[key] ?? '', { channel: CHANNEL, ...params })}`;
        expect(raw, `${f} ${key}`).toContain(`#${CHANNEL}`);
        const masked = new ReportRedactor().line(raw);
        // Exactement le salon, rien d'autre : ni fuite, ni masquage du reste de la ligne.
        expect(masked, `${f} ${key}`).toBe(raw.replace(`#${CHANNEL}`, '#channel-1'));
      }
    });
  }

  it('contrôle positif : un salon suivi de mots (« #x dans … ») avalerait la fin de la ligne', () => {
    const redactor = new ReportRedactor();
    const raw = `16:12:22  🗑 Suppression dans #${CHANNEL} de 12 msg`;
    expect(redactor.line(raw)).not.toBe(raw.replace(`#${CHANNEL}`, '#channel-1'));
  });
});

// ─────────────────── 3. Bout en bout : un vrai ménage ───────────────────

/** Charge un contrôleur NEUF dont `t()` est dans la langue demandée (détectée à l'import). */
async function cleanupLog(language: string): Promise<string[]> {
  vi.stubGlobal('navigator', { language });
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.resetModules();
  const { VespryController } = await import('./controller');
  const { FakeDiscord, instantPacer, msg, OTHER, status } = await import('../../engine/test-fakes');
  const discord = new FakeDiscord([msg(1), msg(2), msg(3, { author: { id: OTHER, username: 'autre' } })]);
  discord.hook = (r) => (r.method === 'DELETE' && r.path.endsWith(msg(1).id) ? status(403, { code: 50013 }) : undefined);
  const c = new VespryController({
    transport: discord, pacer: instantPacer(), requestToken: async () => 'jeton',
    requestPace: async () => null, reportSchema: async () => {},
  });
  await c.init();
  const plan = await c.cleanup.plan({
    action: 'delete', filters: {}, messageIds: [1, 2, 3].map((n) => msg(n).id),
    scope: { kind: 'guild', guildId: '1', guildName: 'Serveur', channels: [{ id: '11', name: 'général', type: 0 }] },
  });
  const id = 'id' in plan ? plan.id : '';
  const view = () => c.toState().cleanups.find((j) => j.id === id);
  await expect.poll(() => view()?.status).toBe('planned');
  await c.cleanup.start(id);
  await expect.poll(() => view()?.status).toBe('partial');
  return view()?.log ?? [];
}

/** Retire l'horodatage « 16:12:22  » (format de la langue). */
const noClock = (l: string): string => l.replace(/^[\d.:]+ {2}/, '');

describe('ménage de bout en bout : le journal suit la langue de l\'interface', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('anglais', async () => {
    expect((await cleanupLog('en-US')).map(noClock)).toEqual([
      '🔎 Searching for your messages…',
      '✓ Search finished — found: 2, left out: 1',
      '🗑 Messages to delete: 2',
      '· 1/2 processed (OK: 1, refused: 0, failed: 0)',
      '· 2/2 processed (OK: 1, refused: 1, failed: 0)',
      '⚠ Finished — processed: 1, already gone: 0, left alone: 0, refused: 1, failed: 0',
    ]);
  });

  it('français', async () => {
    const log = (await cleanupLog('fr-FR')).map(noClock);
    expect(log[0]).toBe('🔎 Recherche de tes messages…');
    expect(log.at(-1)).toBe('⚠ Terminé — traités : 1, déjà disparus : 0, épargnés : 0, refus : 1, échecs : 0');
  });

  it('japonais : aucun mot français ni anglais ne traîne', async () => {
    const log = (await cleanupLog('ja-JP')).map(noClock);
    expect(log).toHaveLength(6);
    for (const line of log) expect(line, line).not.toMatch(/ménage|supprim|Finished|Messages|processed|traités/i);
  });

  it('l\'horodatage suit la langue (24 h, séparateurs de la locale)', async () => {
    expect((await cleanupLog('fi-FI'))[0]).toMatch(/^\d{2}\.\d{2}\.\d{2} {2}🔎 /);
    expect((await cleanupLog('en-US'))[0]).toMatch(/^\d{2}:\d{2}:\d{2} {2}🔎 /);
  });
});
