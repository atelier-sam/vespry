/**
 * Moteur du ménage. Action destructrice : chaque invariant a son test, joué
 * contre un petit Discord en mémoire qui compte tout ce qui part.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CleanupRunner, type CleanupLogEvent } from './cleanup-runner';
import { CleanupStore } from './cleanup-store';
import {
  estimateMs, requestError, snowflakeAt, verdict, zeroCounts,
  type CleanupFilters, type CleanupJob, type CleanupRequest,
} from './cleanup-types';
import { DiscordApi } from './discord-api';
import { Pacer, type RequestKind } from './pacer';
import { FakeDiscord, instantPacer, ME, msg, ok, OTHER, status, T0 } from './test-fakes';
import type { RawChannel, RawMessage, RawReaction } from './types';

const GUILD = { kind: 'guild' as const, guildId: '1', guildName: 'Serveur', channels: 'all' as const };
const CH = (id: string, type = 0): { id: string; name: string; type: number } => ({ id, name: `salon ${id}`, type });
const other = { id: OTHER, username: 'autre' };
const file = [{ id: '5', filename: 'a.png', size: 1, url: 'https://cdn/a.png', proxy_url: '' }];
const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);

let store: CleanupStore;
let base = 0;
beforeEach(async () => {
  base += 1;
  store = new CleanupStore(`cleanup-test-${base}`);
  await store.init();
});

async function newJob(over: Partial<CleanupRequest> = {}): Promise<CleanupJob> {
  const job: CleanupJob = {
    id: `j${Math.random()}`, accountId: ME, action: 'delete', scope: GUILD, filters: { keepPinned: true }, ...over,
    status: 'planning', phase: 'plan', scan: { segment: 0, before: null, offset: 0 }, counts: zeroCounts(),
    seen: 0, pages: 0, foundIn: [], sample: [], incomplete: false, createdAt: 1, updatedAt: 1,
  };
  await store.createJob(job);
  return job;
}

function apiOn(discord: FakeDiscord, user = ME): DiscordApi {
  const api = new DiscordApi({ transport: discord, pacer: instantPacer() });
  api.bindUser(user);
  return api;
}

interface Run { log: CleanupLogEvent[]; abort: AbortController }

async function execute(
  discord: FakeDiscord, job: CleanupJob, run: Run = { log: [], abort: new AbortController() },
  api = apiOn(discord), threads: RawChannel[] = [],
): Promise<Run> {
  await new CleanupRunner(api, store, job, {
    signal: run.abort.signal,
    withThreads: async (channels) => [...channels, ...threads],
    onLog: (e) => run.log.push(e),
    onChange: () => {},
  }).execute();
  return run;
}

function go(job: CleanupJob): CleanupJob {
  job.phase = 'run';
  job.status = 'running';
  delete job.stop;
  return job;
}

/** Plan puis action, sans rien changer entre les deux. */
async function full(discord: FakeDiscord, over: Partial<CleanupRequest> = {}): Promise<CleanupJob> {
  const job = await newJob(over);
  await execute(discord, job);
  expect(job.status).toBe('planned');
  await execute(discord, go(job));
  return job;
}

const written = (d: FakeDiscord): string[] => d.writes.map((w) => w.path.split('/')[4] as string);

describe('plan : lecture seule', () => {
  it('compte, garde 20 exemples au plus, et n\'écrit RIEN chez Discord', async () => {
    const d = new FakeDiscord([...range(60).map((n) => msg(n)), msg(100, { author: other })]);
    const job = await newJob();
    await execute(d, job);
    expect(job).toMatchObject({ status: 'planned', counts: { found: 60 }, incomplete: false });
    expect(job.sample).toHaveLength(20);
    // Les deux bouts de la période : le plus récent et le plus ancien.
    expect(job.sample[0]?.text).toBe('texte 60');
    expect(job.sample.at(-1)?.text).toBe('texte 1');
    expect(d.writes).toEqual([]);
    expect(await store.countPending(job.id)).toBe(60);
  });

  it('pagine par max_id, une clé par paramètre, sans jamais répéter un message', async () => {
    const d = new FakeDiscord(range(60).map((n) => msg(n)));
    const job = await newJob();
    await execute(d, job);
    const queries = d.calls.map((c) => [...new URLSearchParams(c.path.split('?')[1]).keys()]);
    for (const keys of queries) expect(new Set(keys).size).toBe(keys.length);
    expect(d.calls.some((c) => c.path.includes('max_id='))).toBe(true);
    const ids = (await store.targets(job.id)).map((t) => t.messageId);
    expect(new Set(ids).size).toBe(60);
  });

  it('conversation privée : recherche dans le salon, pas dans un serveur', async () => {
    const d = new FakeDiscord([msg(1, { channel_id: '77' }), msg(2)]);
    const job = await full(d, { scope: { kind: 'dm', channels: [CH('77', 1)] } });
    expect(job.counts.done).toBe(1);
    expect(d.calls.every((c) => c.path.startsWith('/channels/77/'))).toBe(true);
  });

  it('pages vides alors que l\'index annonce des résultats : saute, borné, et le dit', async () => {
    const d = new FakeDiscord([]);
    d.hook = () => ok({ total_results: 5_000, messages: [] });
    const job = await newJob();
    await execute(d, job);
    expect(job).toMatchObject({ status: 'planned', incomplete: true, counts: { found: 0 } });
    expect(d.calls.length).toBeLessThan(50);
  });

  it('retient chaque salon et fil où il a trouvé un message, pour la copie d\'avant', async () => {
    const d = new FakeDiscord([msg(1), msg(2, { channel_id: '12' }), msg(3, { channel_id: '12' }), msg(4, { channel_id: '13', author: other })]);
    const job = await newJob();
    await execute(d, job);
    expect(job.foundIn.map((c) => c.id).sort()).toEqual(['11', '12']);
  });

  it('tout le serveur : chaque message de l\'aperçu porte le nom de son salon, lu une seule fois', async () => {
    const d = new FakeDiscord([...range(30).map((n) => msg(n)), msg(40, { channel_id: '12' })], [CH('11'), CH('12', 2)]);
    const job = await newJob();
    await execute(d, job);
    expect(new Set(job.sample.map((s) => s.channelName))).toEqual(new Set(['salon 11', 'salon 12']));
    expect(job.foundIn.map((c) => c.name).sort()).toEqual(['salon 11', 'salon 12']);
    expect(d.calls.filter((c) => c.path === '/guilds/1/channels')).toHaveLength(1);
  });

  it('salon illisible : ignoré, les autres sont lus, la liste est dite incomplète', async () => {
    const d = new FakeDiscord([msg(1), msg(2, { channel_id: '12' })]);
    d.hook = (r) => (r.path.includes('channel_id=11') ? status(403, { code: 50001 }) : undefined);
    const job = await newJob({ scope: { ...GUILD, channels: [CH('11'), CH('12')] } });
    const { log } = await execute(d, job);
    expect(job).toMatchObject({ status: 'planned', incomplete: true, counts: { found: 1 } });
    expect(log).toContainEqual({ type: 'channel-closed', channel: 'salon 11' });
  });
});

describe('index de recherche pas prêt (202)', () => {
  const notReady = status(202, { code: 110000, retry_after: 2, documents_indexed: 0 });

  it('attend puis continue', async () => {
    const d = new FakeDiscord([msg(1)]);
    let left = 3;
    d.hook = () => (left-- > 0 ? notReady : undefined);
    const job = await newJob();
    const { log } = await execute(d, job);
    expect(job).toMatchObject({ status: 'planned', counts: { found: 1 } });
    expect(log.filter((e) => e.type === 'index-wait')).toHaveLength(3);
  });

  it('borné : s\'arrête et le dit, jamais « aucun message »', async () => {
    const d = new FakeDiscord([msg(1)]);
    d.hook = () => notReady;
    const job = await newJob();
    await execute(d, job);
    expect(job).toMatchObject({ status: 'paused', stop: 'index' });
    expect(d.calls).toHaveLength(10);
  });
});

describe('seulement MES messages', () => {
  it('une recherche qui rend les messages des autres : aucun n\'est retenu ni touché', async () => {
    const d = new FakeDiscord([msg(1), msg(2, { author: other }), msg(3, { webhook_id: '9' })]);
    d.sloppySearch = true;
    const job = await full(d);
    expect(job.counts).toMatchObject({ found: 1, done: 1, skipped: { 'not-mine': 2 } });
    expect(written(d)).toEqual([msg(1).id]);
  });

  it('auteur différent à la relecture : épargné, aucune écriture', async () => {
    const d = new FakeDiscord([msg(1), msg(2)]);
    const job = await newJob();
    await execute(d, job);
    (d.messages[0] as RawMessage).author = other;
    await execute(d, go(job));
    expect(written(d)).toEqual([msg(2).id]);
    expect(job.counts).toMatchObject({ done: 1 });
    expect(job.counts.spared + job.counts.gone).toBe(1);
  });

  it('chaque requête porte le compte attendu', async () => {
    const d = new FakeDiscord([msg(1)]);
    await full(d);
    expect(d.calls.every((c) => c.asUser === ME)).toBe(true);
  });

  it('client lié à un autre compte : rien ne part, ni lecture ni écriture', async () => {
    const d = new FakeDiscord([msg(1)]);
    const job = await newJob();
    await execute(d, job);
    const before = d.calls.length;
    await execute(d, go(job), undefined, apiOn(d, OTHER));
    expect(job).toMatchObject({ status: 'paused', stop: 'account' });
    expect(d.calls).toHaveLength(before);
  });
});

describe('seulement ce que le plan a trouvé', () => {
  it('filtres revérifiés ici, même si la recherche les ignore', async () => {
    const wanted = msg(50, { content: 'Mot http://x', attachments: file });
    const d = new FakeDiscord([
      wanted,
      msg(5, { content: 'mot http://x', attachments: file }),
      msg(95, { content: 'mot http://x', attachments: file }),
      msg(51, { content: 'autre http://x', attachments: file }),
      msg(52, { content: 'mot http://x' }),
      msg(53, { content: 'mot', attachments: file }),
      msg(54, { content: 'mot http://x', attachments: file, pinned: true }),
      msg(55, { content: 'mot http://x', attachments: file, channel_id: '12' }),
    ]);
    d.sloppySearch = true;
    const filters: CleanupFilters = {
      afterMs: T0 + 10 * 60_000, beforeMs: T0 + 90 * 60_000, keyword: 'mot', hasAttachment: true, hasLink: true, keepPinned: true,
    };
    const job = await full(d, { filters, scope: { ...GUILD, channels: [CH('11')] } });
    expect(written(d)).toEqual([wanted.id]);
    // Le plus récent est écarté par `max_id` : il n'arrive pas jusqu'au filtre, vérifié à part.
    expect(job.counts).toMatchObject({ found: 1, done: 1, skipped: { filtered: 4, pinned: 1, elsewhere: 1 } });
    expect(verdict(job, msg(95, { content: 'mot http://x', attachments: file }))).toBe('filtered');
  });

  it('bornes de dates incluses', async () => {
    const d = new FakeDiscord([msg(9), msg(10), msg(20), msg(21)]);
    await full(d, { filters: { afterMs: T0 + 10 * 60_000, beforeMs: T0 + 20 * 60_000 } });
    expect(written(d).sort()).toEqual([msg(10).id, msg(20).id].sort());
  });

  it('posté après le plan : jamais touché', async () => {
    const d = new FakeDiscord([msg(1)]);
    const job = await newJob();
    await execute(d, job);
    d.messages.push(msg(2), msg(3));
    await execute(d, go(job));
    expect(written(d)).toEqual([msg(1).id]);
  });

  it('épinglé ou réécrit après le plan : épargné et compté', async () => {
    const d = new FakeDiscord([msg(1), msg(2), msg(3)]);
    const job = await newJob({ filters: { keyword: 'texte' } });
    await execute(d, job);
    (d.messages[0] as RawMessage).pinned = true;
    (d.messages[1] as RawMessage).content = 'tout autre chose';
    await execute(d, go(job));
    expect(written(d)).toEqual([msg(3).id]);
    expect(job).toMatchObject({ status: 'completed', counts: { done: 1, spared: 2 } });
  });

  it('épinglés : gardés par défaut, traités seulement si on le demande', async () => {
    const rules = { action: 'delete' as const, accountId: ME, scope: GUILD };
    const pinned = msg(1, { pinned: true });
    expect(verdict({ ...rules, filters: {} }, pinned)).toBe('pinned');
    expect(verdict({ ...rules, filters: { keepPinned: false } }, pinned)).toBeNull();
  });

  it('message incomplet (épinglé inconnu, date illisible) : jamais touché', () => {
    const rules = { action: 'delete' as const, accountId: ME, scope: GUILD, filters: {} };
    const { pinned: _p, ...noPin } = msg(1);
    expect(verdict(rules, noPin as RawMessage)).toBe('unreadable');
    expect(verdict(rules, msg(1, { timestamp: 'hier' }))).toBe('unreadable');
  });

  it('messages système et d\'application : sautés et comptés', async () => {
    const d = new FakeDiscord([msg(1), msg(2, { type: 19 }), msg(3, { type: 6 }), msg(4, { type: 7 }), msg(5, { type: 20 })]);
    const job = await full(d);
    expect(written(d).sort()).toEqual([msg(1).id, msg(2).id].sort());
    expect(job.counts).toMatchObject({ done: 2, skipped: { system: 3 } });
  });
});

describe('messages cochés à la main', () => {
  const ONE = { ...GUILD, channels: [CH('11')] };
  const ids = (...n: number[]): string[] => n.map((x) => msg(x).id);

  it('les autres, les épinglés et les non cochés ne sont jamais touchés', async () => {
    const d = new FakeDiscord([msg(1), msg(2, { author: other }), msg(3, { pinned: true }), msg(4), msg(5)]);
    const job = await full(d, { scope: ONE, messageIds: ids(1, 2, 3, 4) });
    expect(written(d).sort()).toEqual(ids(1, 4).sort());
    expect(job.counts).toMatchObject({ found: 2, done: 2, skipped: { 'not-mine': 1, pinned: 1 } });
  });

  it('le plan lit l\'historique, une page pour plusieurs messages, sans rien écrire', async () => {
    const d = new FakeDiscord(range(250).map((n) => msg(n)));
    const job = await newJob({ scope: ONE, messageIds: ids(250, 249, 160, 3) });
    await execute(d, job);
    expect(job).toMatchObject({ status: 'planned', incomplete: false, counts: { found: 4 } });
    expect(d.calls.map((c) => c.path.split('?')[0])).toEqual(['/channels/11/messages', '/channels/11/messages']);
    expect(d.writes).toEqual([]);
  });

  it('message coché disparu : écarté et compté, les autres suivent', async () => {
    const d = new FakeDiscord([msg(1), msg(3)]);
    const job = await newJob({ scope: ONE, messageIds: ids(1, 2, 3, 9) });
    await execute(d, job);
    expect(job).toMatchObject({ status: 'planned', counts: { found: 2, skipped: { unreadable: 2 } } });
  });

  it('historique vide ou salon fermé : rien n\'est retenu, et la liste est dite incomplète', async () => {
    for (const answer of [ok([]), status(403, { code: 50001 })]) {
      const d = new FakeDiscord([msg(1), msg(2)]);
      d.hook = () => answer;
      const job = await newJob({ scope: ONE, messageIds: ids(1, 2) });
      await execute(d, job);
      expect(job).toMatchObject({ status: 'planned', incomplete: true, counts: { found: 0, skipped: { unreadable: 2 } } });
      expect(d.calls).toHaveLength(1);
    }
  });

  it('interrompu entre deux pages : reprend sans doublon', async () => {
    const d = new FakeDiscord(range(250).map((n) => msg(n)));
    const job = await newJob({ scope: ONE, messageIds: ids(250, 100, 1) });
    const run: Run = { log: [], abort: new AbortController() };
    d.hook = () => { if (d.calls.length === 2) run.abort.abort(); return undefined; };
    await execute(d, job, run);
    d.hook = null;
    const saved = (await store.listJobs())[0] as CleanupJob;
    await execute(d, saved);
    expect(saved).toMatchObject({ status: 'planned', counts: { found: 3 } });
    expect((await store.targets(saved.id)).map((t) => t.messageId)).toEqual(ids(250, 100, 1));
  });

  it('`verdict` refuse lui-même un id hors liste', () => {
    const rules = { action: 'delete' as const, accountId: ME, scope: ONE, filters: {}, messageIds: ids(1) };
    expect(verdict(rules, msg(1))).toBeNull();
    expect(verdict(rules, msg(2))).toBe('elsewhere');
  });
});

describe('la relecture vaut au moment d\'émettre', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  /** Pacer dont la première écriture tombe sur une pause d'une heure, `during` se passe pendant ce temps. */
  class PausingPacer extends Pacer {
    private paused = false;
    constructor(private readonly during: () => void) {
      let t = 0;
      super('discreet', { now: () => (t += 1), sleep: async () => {}, random: () => 0 });
    }
    override run<T>(kind: RequestKind, fn: () => Promise<T>): Promise<T> {
      if (kind !== 'delete' || this.paused) return super.run(kind, fn);
      this.paused = true;
      return super.run(kind, async () => { this.during(); return fn(); });
    }
  }

  const reactions = [{ count: 1, me: true, emoji: { id: null, name: '👍' } }];
  for (const request of [
    { action: 'delete' }, { action: 'edit', replacement: '.' }, { action: 'unreact' },
  ] as Partial<CleanupRequest>[]) {
    it(`${request.action} : épinglé pendant une longue pause → relu, épargné, et le suivant est traité`, async () => {
      const d = new FakeDiscord([msg(1, { reactions }), msg(2, { reactions })]);
      const job = await newJob(request);
      await execute(d, job);
      const real = Date.now.bind(Date);
      let shift = 0;
      vi.spyOn(Date, 'now').mockImplementation(() => real() + shift);
      const pacer = new PausingPacer(() => {
        shift = 60 * 60_000;
        (d.messages[1] as RawMessage).pinned = true;
      });
      const api = new DiscordApi({ transport: d, pacer });
      api.bindUser(ME);
      await execute(d, go(job), undefined, api);
      expect(written(d)).toEqual([msg(1).id]);
      expect(job).toMatchObject({ status: 'completed', counts: { done: 1, spared: 1 } });
    });
  }
});

describe('arrêt net au premier refus', () => {
  const stops = [
    ['auth', status(401)],
    ['refused', status(403, { code: 40002 })],
    ['refused', status(400, { captcha_key: ['captcha-required'] })],
    ['rate-limited', status(429, {}, { retryAfterSec: 600 })],
    ['blocked', status(503, null, { nonJson: true })],
  ] as const;

  for (const [stop, answer] of stops) {
    it(`${answer.status} → pause « ${stop} », plus rien ne part, le reste est gardé`, async () => {
      const d = new FakeDiscord(range(5).map((n) => msg(n)));
      const job = await newJob();
      await execute(d, job);
      d.hook = (r) => (r.method === 'DELETE' ? answer : undefined);
      const api = apiOn(d);
      await execute(d, go(job), undefined, api);
      expect(job).toMatchObject({ status: 'paused', stop, counts: { done: 0, refused: 0, failed: 0 } });
      expect(d.writes).toHaveLength(1);
      expect(await store.countPending(job.id)).toBe(5);
      const before = d.calls.length;
      await execute(d, go(job), undefined, api);
      expect(d.calls).toHaveLength(before); // verrou posé : aucune requête
    });
  }

  it('historique vide à la relecture : refusé, jamais « déjà disparu »', async () => {
    const d = new FakeDiscord(range(5).map((n) => msg(n)));
    const job = await newJob();
    await execute(d, job);
    // Droit de lire l'historique perdu : la recherche ne cite plus rien, l'historique rend une page vide.
    d.hook = (r) => (r.path.includes('/search') ? ok({ total_results: 0, messages: [] }) : ok([]));
    await execute(d, go(job));
    expect(job).toMatchObject({ status: 'partial', counts: { done: 0, gone: 0, refused: 5 } });
    expect(d.writes).toEqual([]);
  });

  it('403 sur un message isolé : compté, on continue ; 404 : déjà fait', async () => {
    const d = new FakeDiscord(range(4).map((n) => msg(n)));
    d.hook = (r) => (r.method !== 'DELETE' ? undefined
      : r.path.endsWith(msg(3).id) ? status(403, { code: 50013 })
        : r.path.endsWith(msg(2).id) ? status(404, { code: 10008 }) : undefined);
    const job = await full(d);
    expect(job).toMatchObject({ status: 'partial', counts: { done: 2, refused: 1, gone: 1, failed: 0 } });
    expect(d.writes).toHaveLength(4);
  });

  it('fil archivé (50083) : ce fil est abandonné sans autre envoi, les autres salons continuent', async () => {
    const d = new FakeDiscord([...range(5).map((n) => msg(n, { channel_id: '12' })), msg(9)]);
    d.hook = (r) => (r.method === 'DELETE' && r.path.startsWith('/channels/12/') ? status(400, { code: 50083 }) : undefined);
    const job = await full(d, { scope: { ...GUILD, channels: [CH('12', 11), CH('11')] } });
    expect(d.writes.filter((w) => w.path.startsWith('/channels/12/'))).toHaveLength(1);
    expect(job).toMatchObject({ status: 'partial', counts: { done: 1, refused: 5 } });
  });

  it('trois échecs de suite : pause « errors », ces messages restent à faire', async () => {
    const d = new FakeDiscord(range(6).map((n) => msg(n)));
    const job = await newJob();
    await execute(d, job);
    d.hook = (r) => (r.method === 'DELETE' ? status(500, {}) : undefined);
    await execute(d, go(job));
    expect(job).toMatchObject({ status: 'paused', stop: 'errors', counts: { done: 0, failed: 0 } });
    expect(d.writes).toHaveLength(3);
    expect(await store.countPending(job.id)).toBe(6);
  });
});

describe('reprise', () => {
  it('pause au milieu, moteur neuf depuis la base : chaque message supprimé UNE fois', async () => {
    const d = new FakeDiscord(range(40).map((n) => msg(n)));
    const job = await newJob();
    await execute(d, job);
    const run: Run = { log: [], abort: new AbortController() };
    d.hook = () => { if (d.writes.length === 15) run.abort.abort(); return undefined; };
    await execute(d, go(job), run);
    expect(d.writes).toHaveLength(15);
    d.hook = null;
    const saved = (await store.listJobs())[0] as CleanupJob;
    expect(saved.counts.done).toBe(15);
    await execute(d, go(saved));
    expect(saved).toMatchObject({ status: 'completed', counts: { found: 40, done: 40, gone: 0 } });
    expect(new Set(written(d)).size).toBe(40);
    expect(d.writes).toHaveLength(40);
  });

  it('plantage entre la suppression et son enregistrement : pas de second envoi', async () => {
    const d = new FakeDiscord([msg(1), msg(2)]);
    const job = await newJob();
    await execute(d, job);
    const commit = store.commit.bind(store);
    store.commit = async (j, t) => {
      if (d.writes.length === 1) throw new Error('plantage');
      return commit(j, t);
    };
    await expect(execute(d, go(job))).rejects.toThrow('plantage');
    store.commit = commit;
    const saved = (await store.listJobs())[0] as CleanupJob;
    await execute(d, go(saved));
    expect(saved.counts).toMatchObject({ done: 1, gone: 1 });
    expect(new Set(written(d)).size).toBe(2);
    expect(d.writes).toHaveLength(2);
  });

  it('recherche interrompue : reprend à la page près, sans doublon', async () => {
    const d = new FakeDiscord(range(80).map((n) => msg(n)));
    const job = await newJob();
    const run: Run = { log: [], abort: new AbortController() };
    d.hook = () => { if (d.calls.length === 2) run.abort.abort(); return undefined; };
    await execute(d, job, run);
    expect(job.status).toBe('planning');
    d.hook = null;
    const saved = (await store.listJobs())[0] as CleanupJob;
    expect(saved.counts.found).toBeLessThan(80);
    await execute(d, saved);
    expect(saved).toMatchObject({ status: 'planned', counts: { found: 80 } });
    expect(new Set((await store.targets(saved.id)).map((t) => t.messageId)).size).toBe(80);
  });

  it('pause pendant la dernière page : ne devient pas « prêt » dans le dos de l\'utilisateur', async () => {
    const d = new FakeDiscord([msg(1)]);
    const job = await newJob();
    const run: Run = { log: [], abort: new AbortController() };
    d.hook = () => { run.abort.abort(); return undefined; };
    await execute(d, job, run);
    expect(job.status).toBe('planning');
  });

  it('ménage effacé pendant la recherche : elle s\'arrête à la page en cours', async () => {
    const d = new FakeDiscord(range(80).map((n) => msg(n)));
    const job = await newJob();
    d.hook = async () => { await store.deleteJob(job.id); return undefined; };
    await execute(d, job);
    expect(d.calls.filter((c) => c.path.includes('/search'))).toHaveLength(1);
    expect(await store.listJobs()).toEqual([]);
  });

  it('ménage effacé pendant qu\'il tourne : s\'arrête et ne réapparaît pas', async () => {
    const d = new FakeDiscord(range(5).map((n) => msg(n)));
    const job = await newJob();
    await execute(d, job);
    d.hook = async (r) => { if (r.method === 'DELETE') await store.deleteJob(job.id); return undefined; };
    await execute(d, go(job));
    expect(d.writes).toHaveLength(1);
    expect(await store.listJobs()).toEqual([]);
    expect(await store.targets(job.id)).toEqual([]);
  });
});

describe('réécrire', () => {
  it('remplace le texte, saute les messages sans texte, ne renvoie pas un texte déjà remplacé', async () => {
    const d = new FakeDiscord([msg(1), msg(2, { content: '', attachments: file }), msg(3, { content: '.' })]);
    const job = await full(d, { action: 'edit', replacement: '.' });
    expect(d.writes).toEqual([
      { method: 'PATCH', path: `/channels/11/messages/${msg(1).id}`, body: { content: '.' }, asUser: ME },
    ]);
    expect(job.counts).toMatchObject({ found: 2, done: 2, skipped: { 'no-text': 1 } });
  });
});

describe('retirer ses réactions', () => {
  const r = (name: string, over: Partial<RawReaction> = {}): RawReaction => ({ count: 2, emoji: { id: null, name }, me: true, ...over });

  it('les miennes seulement, fils compris, super-réactions comptées à part', async () => {
    const d = new FakeDiscord([
      msg(1, { author: other, reactions: [r('👍'), r('👎', { me: false })] }),
      msg(2, { channel_id: '12', reactions: [r('hibou', { emoji: { id: '55', name: 'hibou' } })] }),
      msg(3, { reactions: [r('✨', { me: false, me_burst: true })] }),
    ], [CH('11'), CH('4', 4), CH('15', 15)]);
    const job = await newJob({ action: 'unreact' });
    await execute(d, job, undefined, undefined, [{ id: '12', type: 11, name: 'fil' }]);
    expect(job).toMatchObject({ status: 'planned', counts: { found: 2, skipped: { 'super-reaction': 1 } } });
    expect(d.writes).toEqual([]);
    await execute(d, go(job));
    expect(job).toMatchObject({ status: 'completed', counts: { done: 2 } });
    expect(d.writes.map((w) => w.path).sort()).toEqual([
      `/channels/11/messages/${msg(1).id}/reactions/${encodeURIComponent('👍')}/@me`,
      `/channels/12/messages/${msg(2).id}/reactions/hibou%3A55/@me`,
    ].sort());
    expect(d.messages.find((m) => m.id === msg(1).id)?.reactions?.map((x) => x.emoji.name)).toEqual(['👎']);
  });

  it('réaction retirée entre-temps : rien n\'est envoyé', async () => {
    const d = new FakeDiscord([msg(1, { reactions: [r('👍')] })]);
    const job = await newJob({ action: 'unreact' });
    await execute(d, job);
    (d.messages[0] as RawMessage).reactions = [];
    await execute(d, go(job));
    expect(d.writes).toEqual([]);
    expect(job.counts.gone).toBe(1);
  });
});

describe('rythme', () => {
  it('jamais deux requêtes à la fois, et chaque requête passe par le Pacer', async () => {
    const d = new FakeDiscord(range(30).map((n) => msg(n)));
    const pacer = instantPacer();
    const api = new DiscordApi({ transport: d, pacer });
    api.bindUser(ME);
    const job = await newJob();
    await execute(d, job, undefined, api);
    await execute(d, go(job), undefined, api);
    expect(d.maxInFlight).toBe(1);
    expect(pacer.snapshot().requests).toBe(d.calls.length);
  });

  it('une lecture pour 25 suppressions environ', async () => {
    const d = new FakeDiscord(range(100).map((n) => msg(n)));
    const job = await newJob();
    await execute(d, job);
    const reads = d.calls.length;
    await execute(d, go(job));
    expect(d.calls.length - reads - 100).toBeLessThanOrEqual(5);
  });

  it('durée estimée : pauses longues comprises, nulle quand tout est fait', () => {
    const counts = { ...zeroCounts(), found: 1_000 };
    const h = estimateMs({ action: 'delete', counts, pages: 40 }, 'discreet') / 3_600_000;
    expect(h).toBeGreaterThan(1.25);
    expect(h).toBeLessThan(1.7);
    expect(estimateMs({ action: 'delete', counts, pages: 40 }, 'normal')).toBeLessThan(h * 3_600_000);
    expect(estimateMs({ action: 'delete', counts: { ...counts, done: 1_000 }, pages: 40 }, 'discreet')).toBe(0);
  });
});

describe('contrôle d\'une demande', () => {
  const base: CleanupRequest = { action: 'delete', scope: GUILD, filters: {} };
  it('accepte l\'ordinaire, refuse l\'ambigu', () => {
    expect(requestError(base)).toBeNull();
    expect(requestError({ ...base, scope: { ...GUILD, channels: [] } })).toBe('scope');
    expect(requestError({ ...base, scope: { ...GUILD, guildId: '@me' } })).toBe('scope');
    expect(requestError({ ...base, filters: { keyword: '  ' } })).toBe('keyword');
    expect(requestError({ ...base, filters: { afterMs: 2, beforeMs: 1 } })).toBe('dates');
    expect(requestError({ ...base, filters: { afterMs: NaN } })).toBe('dates');
    expect(requestError({ ...base, action: 'edit' })).toBe('replacement');
    expect(requestError({ ...base, action: 'edit', replacement: 'x'.repeat(2001) })).toBe('replacement');
    expect(requestError({ ...base, replacement: 'x' })).toBe('replacement');
  });
  it('messages cochés : un salon, des ids valides, liste non vide, suppression seulement', () => {
    const picked: CleanupRequest = { ...base, scope: { ...GUILD, channels: [CH('11')] }, messageIds: ['1', '2'] };
    expect(requestError(picked)).toBeNull();
    expect(requestError({ ...picked, messageIds: [] })).toBe('scope');
    expect(requestError({ ...picked, messageIds: ['1', '../x'] })).toBe('scope');
    expect(requestError({ ...picked, scope: GUILD })).toBe('scope');
    expect(requestError({ ...picked, scope: { ...GUILD, channels: [CH('11'), CH('12')] } })).toBe('scope');
    expect(requestError({ ...picked, action: 'unreact' })).toBe('state');
  });
  it('snowflakeAt : l\'id porte la date', () => {
    expect(Number(BigInt(snowflakeAt(T0)) >> 22n) + 1_420_070_400_000).toBe(T0);
  });
});
