/**
 * Ménage vu du contrôleur : jamais en même temps qu'un export, jamais relancé
 * seul après un redémarrage, jamais repris sous un autre compte.
 */
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeDiscord, instantPacer, ME, msg, OTHER, status } from '../../engine/test-fakes';
import { ALL_MEDIA } from '../../engine/checkpoint-types';
import type { CleanupRequest, CleanupView } from '../../engine/cleanup-types';
import type { TransportRequest } from '../../engine/transport';
import { VespryController } from './controller';

const REQUEST: CleanupRequest = {
  action: 'delete', scope: { kind: 'guild', guildId: '1', guildName: 'Serveur', channels: 'all' }, filters: {},
};
const EXPORT = { includeThreads: false, zones: [], zoneMode: 'any' as const, partitionSize: 0, formats: ['json' as const] };
const isMine = (r: TransportRequest): boolean => r.path.includes('author_id=') || r.method !== 'GET';

beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()); });
afterEach(() => { vi.unstubAllGlobals(); });

async function boot(d: FakeDiscord): Promise<VespryController> {
  const c = new VespryController({
    transport: d, pacer: instantPacer(), requestToken: async () => 'jeton', requestPace: async () => null,
    reportSchema: async () => {}, download: async () => {},
  });
  await c.init();
  return c;
}

const view = (c: VespryController): CleanupView => c.toState().cleanups.at(-1) as CleanupView;
const until = (c: VespryController, s: CleanupView['status']): Promise<void> => expect.poll(() => view(c)?.status).toBe(s);

async function planned(c: VespryController): Promise<string> {
  const r = await c.cleanup.exec({ cmd: 'cleanup-plan', request: REQUEST });
  await until(c, 'planned');
  return r.cleanupId as string;
}

/** Bloque les requêtes choisies jusqu'à `release()`. */
function gate(d: FakeDiscord, match: (r: TransportRequest) => boolean): { reached: () => boolean; release: () => void } {
  let release = (): void => {};
  let reached = false;
  const open = new Promise<void>((r) => { release = r; });
  d.hook = async (r) => {
    if (match(r)) { reached = true; await open; }
    return undefined;
  };
  return { reached: () => reached, release: () => release() };
}

describe('parcours', () => {
  it('plan, puis lancement : la vue suit, sans données internes', async () => {
    const d = new FakeDiscord([msg(1), msg(2)]);
    const c = await boot(d);
    const id = await planned(c);
    expect(d.writes).toEqual([]);
    expect(view(c)).toMatchObject({ id, counts: { found: 2 }, filters: { keepPinned: true } });
    expect(view(c).estimatedMs).toBeGreaterThan(0);
    expect(view(c)).not.toHaveProperty('accountId');
    expect(await c.cleanup.exec({ cmd: 'cleanup-start', id })).toEqual({ ok: true });
    await until(c, 'completed');
    expect(d.messages).toEqual([]);
    // Un ménage fini ne se relance pas.
    expect(await c.cleanup.exec({ cmd: 'cleanup-start', id })).toEqual({ ok: false, cleanupError: 'state' });
  });

  it('sans lancement explicite, rien n\'est jamais supprimé', async () => {
    const d = new FakeDiscord([msg(1)]);
    const c = await boot(d);
    const id = await planned(c);
    await c.onDiscordTabReady();
    c.clearHalt();
    expect(await c.cleanup.exec({ cmd: 'cleanup-resume', id })).toMatchObject({ cleanupError: 'state' });
    expect(d.writes).toEqual([]);
  });

  it('pause, reprise, puis oubli', async () => {
    const d = new FakeDiscord([msg(1), msg(2), msg(3)]);
    const c = await boot(d);
    const id = await planned(c);
    const g = gate(d, (r) => r.method === 'DELETE');
    await c.cleanup.start(id);
    await expect.poll(g.reached).toBe(true);
    expect(await c.cleanup.pause(id)).toBeNull();
    g.release();
    await expect.poll(() => c.cleanup.busy).toBe(false);
    expect(view(c)).toMatchObject({ status: 'paused', stop: 'user', counts: { done: 1 } });
    expect(d.writes).toHaveLength(1);
    expect(await c.cleanup.resume(id)).toBeNull();
    await until(c, 'completed');
    expect(d.writes).toHaveLength(3);
    expect(await c.cleanup.remove(id)).toBeNull();
    expect(c.toState().cleanups).toEqual([]);
  });

  it('refus de Discord : pause, et seul « Reprendre » relance', async () => {
    const d = new FakeDiscord([msg(1), msg(2)]);
    const c = await boot(d);
    const id = await planned(c);
    d.hook = (r) => (r.method === 'DELETE' ? status(403, { code: 40002 }) : undefined);
    await c.cleanup.start(id);
    await until(c, 'paused');
    expect(view(c).stop).toBe('refused');
    expect(c.halt).toBe('refused');
    await c.onDiscordTabReady();
    expect(d.writes).toHaveLength(1);
    d.hook = null;
    await c.cleanup.resume(id);
    await until(c, 'completed');
    expect(c.halt).toBeNull();
  });
});

describe('messages cochés dans l\'aperçu', () => {
  it('seuls les miens, non épinglés et cochés partent ; la vue dit combien étaient cochés', async () => {
    const d = new FakeDiscord([msg(1), msg(2), msg(3, { pinned: true }), msg(4, { author: { id: OTHER, username: 'autre' } })]);
    const c = await boot(d);
    const { cleanupId: id = '' } = await c.cleanup.exec({ cmd: 'cleanup-plan', request: {
      action: 'delete', filters: {}, messageIds: [2, 3, 4].map((n) => msg(n).id),
      scope: { kind: 'guild', guildId: '1', guildName: 'Serveur', channels: [{ id: '11', name: 'général', type: 0 }] },
    } });
    await until(c, 'planned');
    expect(view(c)).toMatchObject({ picked: 3, counts: { found: 1, skipped: { pinned: 1, 'not-mine': 1 } } });
    expect(view(c)).not.toHaveProperty('messageIds');
    await c.cleanup.start(id);
    await until(c, 'completed');
    expect(d.messages.map((m) => m.id)).toEqual([1, 3, 4].map((n) => msg(n).id));
  });
});

describe('un ménage et un export ne tournent jamais ensemble', () => {
  it('export en cours : le ménage attend et le dit', async () => {
    const d = new FakeDiscord([msg(1)]);
    const c = await boot(d);
    const g = gate(d, (r) => /\/messages\?limit=100$/.test(r.path));
    await c.enqueue({ id: '1', name: 'Serveur' }, d.channels, ALL_MEDIA, EXPORT);
    await expect.poll(g.reached).toBe(true);
    await c.cleanup.plan(REQUEST);
    expect(view(c)).toMatchObject({ status: 'planning', waiting: 'export' });
    await new Promise((r) => setTimeout(r, 30));
    expect(d.calls.some(isMine)).toBe(false);
    g.release();
    await until(c, 'planned');
    expect(c.queue[0]?.status).toBe('completed');
  });

  it('ménage en cours : l\'export (planifié compris) attend la fin', async () => {
    const d = new FakeDiscord([msg(1), msg(2)]);
    const c = await boot(d);
    const id = await planned(c);
    const g = gate(d, (r) => r.method === 'DELETE');
    await c.cleanup.start(id);
    await expect.poll(g.reached).toBe(true);
    const from = d.calls.length;
    await c.enqueue({ id: '1', name: 'Serveur' }, d.channels, ALL_MEDIA, EXPORT, 'schedule');
    await new Promise((r) => setTimeout(r, 30));
    expect(d.calls).toHaveLength(from);
    g.release();
    await expect.poll(() => c.queue[0]?.status).toBe('completed');
    const after = d.calls.slice(from);
    const firstExport = after.findIndex((r) => !isMine(r));
    expect(firstExport).toBeGreaterThan(-1);
    expect(after.slice(firstExport).some(isMine)).toBe(false);
    expect(view(c).status).toBe('completed');
  });
});

describe('redémarrage', () => {
  /** Laisse un ménage « en cours » dans la base, comme après un plantage. */
  async function crashed(d: FakeDiscord): Promise<string> {
    const c = await boot(d);
    const id = await planned(c);
    gate(d, (r) => r.method === 'DELETE'); // jamais relâché
    await c.cleanup.start(id);
    await expect.poll(() => d.writes.length).toBe(1);
    d.hook = null;
    return id;
  }

  it('ne repart jamais seul ; un clic finit le travail', async () => {
    const d = new FakeDiscord([msg(1), msg(2)]);
    const id = await crashed(d);
    const c = await boot(d);
    await c.onDiscordTabReady();
    expect(view(c)).toMatchObject({ id, status: 'paused', stop: 'interrupted' });
    expect(d.writes).toHaveLength(1);
    await c.cleanup.resume(id);
    await until(c, 'completed');
    expect(d.messages).toEqual([]);
  });

  it('sous un AUTRE compte : lancer et reprendre sont refusés, rien ne part', async () => {
    const d = new FakeDiscord([msg(1), msg(2)]);
    const id = await crashed(d);
    d.user = OTHER;
    const c = await boot(d);
    const from = d.calls.length;
    expect(await c.cleanup.exec({ cmd: 'cleanup-resume', id })).toEqual({ ok: false, cleanupError: 'account' });
    await c.onDiscordTabReady();
    expect(d.calls).toHaveLength(from);
    expect(view(c).status).toBe('paused');
    d.user = ME;
  });
});
