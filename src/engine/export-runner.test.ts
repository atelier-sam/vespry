import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckpointStore } from './checkpoint-store';
import {
  ExportRunner, planGuildExport,
  type ProgressSnapshot,
} from './export-runner';
import { collectGuildThreads, VespryController } from '../content/overlay/controller';
import { FakeTransport, instantPacer, ok, status } from './test-fakes';
import { DiscordApi } from './discord-api';
import {
  ChannelType,
  DiscordApiError,
  type RawChannel,
  type RawMessage,
} from './types';
import {
  ALL_MEDIA,
  messageMatchesZones,
  type ExportOptions,
  type SelectionZone,
} from './checkpoint-types';

const OPTS: ExportOptions = {
  includeThreads: false, media: ALL_MEDIA, zones: [],
  zoneMode: 'any', formats: ['json'],
};

function fakeMessage(id: string, withImage = false): RawMessage {
  return {
    id,
    type: 0,
    channel_id: 'c1',
    author: { id: 'u1', username: 'sam' },
    content: `m${id}`,
    timestamp: '2026-01-01T00:00:00.000Z',
    attachments: withImage
      ? [{ id: `att${id}`, filename: 'p.png', size: 1, url: `https://cdn/${id}.png`, proxy_url: '' }]
      : [],
    embeds: [],
  };
}

function batch(start: number, count: number): RawMessage[] {
  return Array.from({ length: count }, (_, i) => fakeMessage(String(start + i)));
}

const channel: RawChannel = { id: 'c1', type: 0, name: 'général' };

/**
 * Stubs des nouvelles méthodes d'estimation introduites par le pré-comptage.
 * Renvoient `null` pour simuler l'absence de search API — l'objectif des
 * tests existants est de couvrir la pagination/reprise, pas le calcul
 * d'estimation. Quand `null`, le runner garde le comportement historique
 * (progression par salons) ; les assertions sur `messageCount` / `cursor`
 * restent valides.
 */
const NULL_SEARCH = {
  searchMessageCount: async (): Promise<number | null> => null,
  searchDmMessageCount: async (): Promise<number | null> => null,
};

/** Faux DiscordApi : sert des lots prédéfinis. */
function fakeApi(batches: RawMessage[][]): DiscordApi {
  let call = 0;
  return {
    getMessages: async (): Promise<RawMessage[]> => batches[call++] ?? [],
    downloadAsset: async (): Promise<Blob> => new Blob(['img']),
    ...NULL_SEARCH,
  } as unknown as DiscordApi;
}

/** Faux DiscordApi : lots prédéfinis par salon + trace des salons appelés. */
function perChannelApi(
  byChannel: Record<string, RawMessage[][]>,
): { api: DiscordApi; calls: string[] } {
  const idx: Record<string, number> = {};
  const calls: string[] = [];
  const api = {
    getMessages: async (channelId: string): Promise<RawMessage[]> => {
      calls.push(channelId);
      const i = idx[channelId] ?? 0;
      idx[channelId] = i + 1;
      return byChannel[channelId]?.[i] ?? [];
    },
    downloadAsset: async (): Promise<Blob | null> => null,
    ...NULL_SEARCH,
  } as unknown as DiscordApi;
  return { api, calls };
}

let store: CheckpointStore;
let counter = 0;

beforeEach(async () => {
  counter += 1;
  store = new CheckpointStore(`runner-test-${counter}`);
  await store.init();
});

describe('ExportRunner', () => {
  it('pagine et persiste tous les messages', async () => {
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [channel], OPTS);
    const runner = new ExportRunner(fakeApi([batch(1, 100), batch(101, 30)]), store);

    const status = await runner.run(runId);

    expect(status).toBe('completed');
    expect(await store.countMessages(runId, 'c1')).toBe(130);
    const ch = await store.getChannel(runId, 'c1');
    expect(ch?.status).toBe('done');
    expect(ch?.cursor).toBe('130'); // id du plus ancien message du dernier lot
  });

  it('reprend un salon depuis son curseur', async () => {
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [channel], OPTS);
    // Le salon a déjà 100 messages et un curseur — un seul lot reste.
    await store.patchChannel(runId, 'c1', { cursor: '100', messageCount: 100, status: 'in_progress' });
    const runner = new ExportRunner(fakeApi([batch(101, 20)]), store);

    await runner.run(runId);

    expect(await store.countMessages(runId, 'c1')).toBe(20);
    expect((await store.getChannel(runId, 'c1'))?.messageCount).toBe(120);
  });

  it('reprend un run multi-salons interrompu et le termine', async () => {
    // Scénario réel : le navigateur a été tué en plein export. À la
    // relance, une instance NEUVE du runner repart du même IndexedDB.
    const c1: RawChannel = { id: 'c1', type: 0, name: 'fini' };
    const c2: RawChannel = { id: 'c2', type: 0, name: 'interrompu' };
    const c3: RawChannel = { id: 'c3', type: 0, name: 'pas-commence' };
    const runId = await planGuildExport(
      store,
      { id: 'g1', name: 'G' },
      [c1, c2, c3],
      OPTS,
    );

    // État laissé par l'interruption : c1 terminé, c2 à moitié (curseur
    // posé), c3 jamais touché.
    await store.patchChannel(runId, 'c1', {
      status: 'done', cursor: '50', messageCount: 50,
    });
    await store.patchChannel(runId, 'c2', {
      status: 'in_progress', cursor: '200', messageCount: 100,
    });

    // Instance neuve (= après redémarrage), même store.
    const { api, calls } = perChannelApi({
      c2: [batch(201, 15), []],
      c3: [batch(1, 30), []],
    });
    const status = await new ExportRunner(api, store).run(runId);

    expect(status).toBe('completed');
    // le salon déjà terminé n'est jamais re-téléchargé
    expect(calls).not.toContain('c1');
    // le salon interrompu reprend à son curseur : 100 déjà là + 15 restants
    expect((await store.getChannel(runId, 'c2'))?.messageCount).toBe(115);
    expect((await store.getChannel(runId, 'c2'))?.status).toBe('done');
    // le salon jamais commencé est traité entièrement
    expect(await store.countMessages(runId, 'c3')).toBe(30);
    expect((await store.getChannel(runId, 'c3'))?.status).toBe('done');
    // le run entier finit terminé
    expect((await store.getRun(runId))?.status).toBe('completed');
  });

  it('export incrémental — n\'exporte que les messages après sinceMs', async () => {
    const dated = (id: string, iso: string): RawMessage => ({
      ...fakeMessage(id), timestamp: iso,
    });
    const runId = await planGuildExport(
      store,
      { id: 'g1', name: 'G' },
      [channel],
      { ...OPTS, sinceMs: Date.parse('2026-03-01T00:00:00.000Z') },
    );
    // lot trié récent → ancien ; le dernier est antérieur au plancher.
    const api = fakeApi([[
      dated('3', '2026-03-10T00:00:00.000Z'),
      dated('2', '2026-03-05T00:00:00.000Z'),
      dated('1', '2026-02-01T00:00:00.000Z'),
    ]]);

    await new ExportRunner(api, store).run(runId);

    // seuls les 2 messages postés après le plancher sont conservés.
    expect(await store.countMessages(runId, 'c1')).toBe(2);
  });

  it('met le run en pause sur une erreur d\'authentification', async () => {
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [channel], OPTS);
    const api = {
      getMessages: async (): Promise<RawMessage[]> => {
        throw new DiscordApiError('auth', 401, 'expirée');
      },
      downloadAsset: async (): Promise<Blob | null> => null,
    ...NULL_SEARCH,
    } as unknown as DiscordApi;

    const status = await new ExportRunner(api, store).run(runId);

    expect(status).toBe('paused');
    expect((await store.getRun(runId))?.status).toBe('paused');
  });

  it('marque un salon partial sur accès refusé et finit en partial', async () => {
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [channel], OPTS);
    const api = {
      getMessages: async (): Promise<RawMessage[]> => {
        throw new DiscordApiError('forbidden', 403, 'refusé');
      },
      downloadAsset: async (): Promise<Blob | null> => null,
    ...NULL_SEARCH,
    } as unknown as DiscordApi;

    const status = await new ExportRunner(api, store).run(runId);

    expect(status).toBe('partial');
    expect((await store.getChannel(runId, 'c1'))?.status).toBe('partial');
  });

  it('borne les médias, réutilise les succès et les échecs à la reprise', async () => {
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [channel], OPTS);
    const repeated = (id: string, withImage = false): RawMessage => ({
      ...fakeMessage(id, withImage),
      author: { id: 'u1', username: 'test', avatar: 'same' },
      content: '<:fixture:88>',
    });
    let requests = 0;
    let active = 0;
    let peak = 0;
    const getMedia = async (url: string): Promise<Blob | null> => {
      requests += 1;
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 2));
      active -= 1;
      return url.includes('/emojis/') ? null : new Blob(['media']);
    };
    let page = 0;
    const api = (getMessages: () => Promise<RawMessage[]>) => ({
      ...NULL_SEARCH, getMessages, downloadAsset: getMedia,
    }) as unknown as DiscordApi;
    const initial = new ExportRunner(api(async () => {
      if (page++ > 0) throw new DiscordApiError('no-tab', 0, 'pause');
      return Array.from({ length: 100 }, (_, i) => repeated(String(i + 1), i < 8));
    }), store);
    expect(await initial.run(runId)).toBe('paused');
    expect(peak).toBe(6);
    expect(requests).toBe(10);

    const events: ProgressSnapshot[] = [];
    const resumed = new ExportRunner(api(async () => [repeated('101')]), store, {
      onProgress: (progress) => events.push(progress),
    });
    expect(await resumed.run(runId)).toBe('completed');
    expect(requests).toBe(10);
    expect(events.at(-1)).toMatchObject({
      assetsDone: 9, assetsFailed: 1, assetsByKind: { avatar: 1, emoji: 0, image: 8 },
    });
  });

  it('télécharge les images au fil de l\'eau', async () => {
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [channel], OPTS);
    const runner = new ExportRunner(fakeApi([[fakeMessage('1', true)]]), store);

    await runner.run(runId);

    const assets = await store.getAssets(runId);
    expect(assets).toHaveLength(1);
    expect(assets[0]?.status).toBe('done');
    expect(assets[0]?.blob).toBeInstanceOf(Blob);
  });

  it('saute un forum sans appeler getMessages (conteneur de posts)', async () => {
    const forum: RawChannel = { id: 'f1', type: ChannelType.GUILD_FORUM, name: 'forum' };
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [forum], OPTS);
    let called = false;
    const api = {
      getMessages: async (): Promise<RawMessage[]> => {
        called = true;
        return [];
      },
      downloadAsset: async (): Promise<Blob | null> => null,
    ...NULL_SEARCH,
    } as unknown as DiscordApi;

    const status = await new ExportRunner(api, store).run(runId);

    expect(status).toBe('completed');
    expect(called).toBe(false); // un forum n'a pas de messages propres
    expect((await store.getChannel(runId, 'f1'))?.status).toBe('done');
  });

  it('concurrence salons — traite N salons en parallèle quand concurrency > 1', async () => {
    // 5 salons, concurrency=2 : à un instant T au moins 2 doivent être en
    // cours simultanément. On instrumente `getMessages` pour mesurer le pic
    // d'activité (entrée incrémente un compteur, sortie le décrémente).
    const channels: RawChannel[] = [
      { id: 'c1', type: 0, name: 'a' },
      { id: 'c2', type: 0, name: 'b' },
      { id: 'c3', type: 0, name: 'c' },
      { id: 'c4', type: 0, name: 'd' },
      { id: 'c5', type: 0, name: 'e' },
    ];
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, channels, OPTS);

    let inFlight = 0;
    let peak = 0;
    const api = {
      getMessages: async (channelId: string): Promise<RawMessage[]> => {
        inFlight += 1;
        if (inFlight > peak) peak = inFlight;
        // Yield à l'event loop pour laisser un autre worker démarrer son
        // propre `getMessages` avant qu'on rende notre lot.
        await new Promise<void>((r) => setTimeout(r, 5));
        inFlight -= 1;
        // Un lot puis vide : un seul appel par salon.
        return [fakeMessage(`${channelId}-1`)];
      },
      downloadAsset: async (): Promise<Blob | null> => null,
    ...NULL_SEARCH,
    } as unknown as DiscordApi;

    const status = await new ExportRunner(api, store, {}, { channelConcurrency: 2 }).run(runId);

    expect(status).toBe('completed');
    expect(peak).toBeGreaterThanOrEqual(2);
    // Cap rate-limit : on n'a JAMAIS dépassé la concurrence demandée.
    expect(peak).toBeLessThanOrEqual(2);
    for (const ch of channels) {
      expect((await store.getChannel(runId, ch.id))?.status).toBe('done');
    }
  });

  it('concurrence salons — fallback séquentiel quand concurrency=1', async () => {
    const channels: RawChannel[] = [
      { id: 'c1', type: 0, name: 'a' },
      { id: 'c2', type: 0, name: 'b' },
      { id: 'c3', type: 0, name: 'c' },
    ];
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, channels, OPTS);

    let inFlight = 0;
    let peak = 0;
    const api = {
      getMessages: async (channelId: string): Promise<RawMessage[]> => {
        inFlight += 1;
        if (inFlight > peak) peak = inFlight;
        await new Promise<void>((r) => setTimeout(r, 5));
        inFlight -= 1;
        return [fakeMessage(`${channelId}-1`)];
      },
      downloadAsset: async (): Promise<Blob | null> => null,
    ...NULL_SEARCH,
    } as unknown as DiscordApi;

    await new ExportRunner(api, store, {}, { channelConcurrency: 1 }).run(runId);

    expect(peak).toBe(1);
  });

  it('enrichit les réactions avec les utilisateurs si l\'option est activée', async () => {
    const reacted: RawMessage = {
      ...fakeMessage('1'),
      reactions: [{ count: 2, emoji: { id: null, name: '👍' } }],
    };
    let batchCall = 0;
    const api = {
      getMessages: async (): Promise<RawMessage[]> => (batchCall++ === 0 ? [reacted] : []),
      downloadAsset: async (): Promise<Blob | null> => null,
    ...NULL_SEARCH,
      getReactions: async (): Promise<{ id: string; username: string }[]> => [
        { id: 'u1', username: 'a' },
        { id: 'u2', username: 'b' },
      ],
    } as unknown as DiscordApi;

    const runId = await planGuildExport(
      store,
      { id: 'g1', name: 'G' },
      [channel],
      { ...OPTS, includeReactionUsers: true },
    );
    await new ExportRunner(api, store).run(runId);

    const msgs: RawMessage[] = [];
    await store.forEachMessage(runId, 'c1', (sm) => msgs.push(sm.message));
    expect(msgs[0]?.reactions?.[0]?.users).toHaveLength(2);
  });
});

describe('messageMatchesZones', () => {
  const base = fakeMessage('1');
  const CH = 'c1';

  it('aucune zone → tout passe', () => {
    expect(messageMatchesZones(base, [], CH)).toBe(true);
  });

  it('zone contenu (insensible à la casse)', () => {
    const m: RawMessage = { ...base, content: 'Hello World' };
    expect(messageMatchesZones(m, [{ kind: 'content', query: 'hello' }], CH)).toBe(true);
    expect(messageMatchesZones(m, [{ kind: 'content', query: 'absent' }], CH)).toBe(false);
  });

  it('zone auteur', () => {
    const m: RawMessage = { ...base, author: { id: 'u', username: 'SamMuselet' } };
    expect(messageMatchesZones(m, [{ kind: 'author', query: 'sam' }], CH)).toBe(true);
    expect(messageMatchesZones(m, [{ kind: 'author', query: 'bob' }], CH)).toBe(false);
  });

  it('zone période', () => {
    const m: RawMessage = { ...base, timestamp: '2026-03-10T00:00:00.000Z' };
    const inRange: SelectionZone = {
      kind: 'period',
      afterMs: Date.parse('2026-03-01'),
      beforeMs: Date.parse('2026-03-20'),
    };
    const outRange: SelectionZone = { kind: 'period', afterMs: Date.parse('2026-04-01') };
    expect(messageMatchesZones(m, [inRange], CH)).toBe(true);
    expect(messageMatchesZones(m, [outRange], CH)).toBe(false);
  });

  it('zone épinglés / pièce jointe / lien', () => {
    expect(messageMatchesZones({ ...base, pinned: true }, [{ kind: 'pinned' }], CH)).toBe(true);
    expect(messageMatchesZones(base, [{ kind: 'pinned' }], CH)).toBe(false);
    expect(messageMatchesZones(fakeMessage('2', true), [{ kind: 'attachment' }], CH)).toBe(true);
    expect(messageMatchesZones(
      { ...base, content: 'voir https://x.com' }, [{ kind: 'link' }], CH,
    )).toBe(true);
  });

  it('zone manuelle — limitée à son salon', () => {
    const zone: SelectionZone = { kind: 'manual', channelId: CH, ids: ['1', '9'] };
    expect(messageMatchesZones(base, [zone], CH)).toBe(true);
    expect(messageMatchesZones(fakeMessage('2'), [zone], CH)).toBe(false);
    expect(messageMatchesZones(base, [zone], 'autre-salon')).toBe(false);
  });

  it('union des zones (OU logique)', () => {
    const m: RawMessage = { ...base, content: 'rien', pinned: true };
    // ne matche pas « contenu » mais matche « épinglés » → union vraie
    expect(messageMatchesZones(
      m, [{ kind: 'content', query: 'absent' }, { kind: 'pinned' }], CH,
    )).toBe(true);
    expect(messageMatchesZones(
      m, [{ kind: 'content', query: 'absent' }, { kind: 'link' }], CH,
    )).toBe(false);
  });

  it('zones has: granulaires (image / sticker / embed)', () => {
    const withImg = fakeMessage('2', true); // pièce jointe .png
    expect(messageMatchesZones(withImg, [{ kind: 'image' }], CH)).toBe(true);
    expect(messageMatchesZones(withImg, [{ kind: 'video' }], CH)).toBe(false);
    const withSticker: RawMessage = {
      ...base, sticker_items: [{ id: 's', name: 'x', format_type: 1 }],
    };
    expect(messageMatchesZones(withSticker, [{ kind: 'sticker' }], CH)).toBe(true);
    const withEmbed: RawMessage = { ...base, embeds: [{ title: 'e' }] };
    expect(messageMatchesZones(withEmbed, [{ kind: 'embed' }], CH)).toBe(true);
  });

  it('négation d une zone (NON logique)', () => {
    const pinned: RawMessage = { ...base, pinned: true };
    expect(messageMatchesZones(pinned, [{ kind: 'pinned', negate: true }], CH))
      .toBe(false);
    expect(messageMatchesZones(base, [{ kind: 'pinned', negate: true }], CH))
      .toBe(true);
  });

  it('mode ET — toutes les zones doivent matcher', () => {
    const m: RawMessage = {
      ...base, content: 'salut', author: { id: 'u', username: 'sam' },
    };
    const zones: SelectionZone[] = [
      { kind: 'author', query: 'sam' },
      { kind: 'content', query: 'salut' },
    ];
    expect(messageMatchesZones(m, zones, CH, 'all')).toBe(true);
    // une seule échoue → faux en mode ET, vrai en mode OU
    const zones2: SelectionZone[] = [
      { kind: 'author', query: 'sam' },
      { kind: 'content', query: 'absent' },
    ];
    expect(messageMatchesZones(m, zones2, CH, 'all')).toBe(false);
    expect(messageMatchesZones(m, zones2, CH, 'any')).toBe(true);
  });

  it('une zone manuelle s ajoute toujours, même en mode ET', () => {
    const m: RawMessage = { ...base, content: 'rien' };
    const zones: SelectionZone[] = [
      { kind: 'content', query: 'absent' },
      { kind: 'manual', channelId: CH, ids: ['1'] },
    ];
    // le critère échoue, mais le message est coché → passe quand même
    expect(messageMatchesZones(m, zones, CH, 'all')).toBe(true);
  });
});

/**
 * Tests du pré-comptage avec dichotomie (Sam 2026-05-19) :
 * - Si `searchMessageCount` retourne < 8000 → estimation directe.
 * - Si retourne exactement 8000 → on suspecte plafonné, on split via
 *   `last_message_id` et on relance 2 searches bornées (max_id + min_id).
 *   Estimation = somme.
 * - Si pas de last_message_id → on garde 8000 brut (pas de fallback).
 */
describe('ExportRunner — pré-comptage avec dichotomie', () => {
  const CH: RawChannel = { id: 'c1', type: 0, name: 'big' };

  function bigSearchApi(plan: {
    /** Valeur retournée pour chaque appel séquentiel à searchMessageCount. */
    sequence: (number | null)[];
    /** last_message_id retourné par getChannel. Null = pas de last. */
    lastId: string | null;
    /** Trace des appels pour assertion. */
    calls: Array<{ maxId?: string; minId?: string }>;
  }): DiscordApi {
    let i = 0;
    return {
      getMessages: async () => [],
      downloadAsset: async () => null,
      getChannel: async () => ({ id: CH.id, type: CH.type, last_message_id: plan.lastId ?? null }),
      searchMessageCount: async (_g: string, _c: string, maxId?: string, minId?: string) => {
        plan.calls.push({
          ...(maxId !== undefined && { maxId }),
          ...(minId !== undefined && { minId }),
        });
        return plan.sequence[i++] ?? null;
      },
      searchDmMessageCount: async (_c: string, maxId?: string, minId?: string) => {
        plan.calls.push({
          ...(maxId !== undefined && { maxId }),
          ...(minId !== undefined && { minId }),
        });
        return plan.sequence[i++] ?? null;
      },
    } as unknown as DiscordApi;
  }

  it('valeur < 8000 → estimation directe, pas de split', async () => {
    const calls: Array<{ maxId?: string; minId?: string }> = [];
    const api = bigSearchApi({ sequence: [1500], lastId: '9999', calls });
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [CH], OPTS);
    const events: ProgressSnapshot[] = [];
    await new ExportRunner(api, store, { onProgress: (s) => events.push(s) }).run(runId);
    // Pré-comptage : 1 appel sans max/min. Pas de split.
    expect(calls.length).toBe(1);
    expect(events[0]!.estimatedMessagesTotal).toBe(1500);
  });

  it('valeur = 8000 → dichotomie en 2 searches bornées (somme)', async () => {
    const calls: Array<{ maxId?: string; minId?: string }> = [];
    // 8000 (plafonné) → split → 6000 anciens + 5500 récents = 11 500.
    const api = bigSearchApi({
      sequence: [8000, 6000, 5500],
      lastId: '9999999999999',
      calls,
    });
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [CH], OPTS);
    const events: ProgressSnapshot[] = [];
    await new ExportRunner(api, store, { onProgress: (s) => events.push(s) }).run(runId);
    expect(calls.length).toBe(3);
    expect(calls[0]).toEqual({}); // search global sans bornes
    expect(calls[1]!.maxId).toBeDefined(); // moitié ancienne
    expect(calls[2]!.minId).toBeDefined(); // moitié récente
    expect(events[0]!.estimatedMessagesTotal).toBe(11_500);
  });

  it('plafonné mais last_message_id null → garde 8000 brut sans split', async () => {
    const calls: Array<{ maxId?: string; minId?: string }> = [];
    const api = bigSearchApi({ sequence: [8000], lastId: null, calls });
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [CH], OPTS);
    const events: ProgressSnapshot[] = [];
    await new ExportRunner(api, store, { onProgress: (s) => events.push(s) }).run(runId);
    expect(calls.length).toBe(1);
    expect(events[0]!.estimatedMessagesTotal).toBe(8000);
  });
});

/**
 * Rolling adjust (Sam 2026-05-19) : l'estimation initiale peut être
 * sous-évaluée (salon > 16k = au-delà de la dichotomie 1 niveau). À
 * mesure que la réalité dépasse, `estimatedMessagesTotal` étire pour
 * ne pas rester bloqué à 100 %.
 */
describe('ExportRunner — rolling adjust de l estimation', () => {
  it('estimatedTotal s étire si messagesTotal dépasse pendant le run', async () => {
    const CH: RawChannel = { id: 'c1', type: 0, name: 'huge' };
    // Estimation initiale 100, on télécharge 150 messages réels en deux
    // pages (100 + 50, puis fin). Le rolling adjust doit étirer
    // estimatedTotal pour que la barre n'explose pas au-dessus de 100 %.
    let call = 0;
    const pages = [batch(1, 100), batch(101, 50), []];
    const api = {
      getMessages: async () => pages[call++] ?? [],
      downloadAsset: async () => null,
      getChannel: async () => ({ id: CH.id, type: CH.type, last_message_id: null }),
      searchMessageCount: async () => 100,
      searchDmMessageCount: async () => null,
    } as unknown as DiscordApi;
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [CH], OPTS);
    const events: ProgressSnapshot[] = [];
    await new ExportRunner(api, store, { onProgress: (s) => events.push(s) }).run(runId);
    const last = events[events.length - 1]!;
    expect(last.messagesTotal).toBe(150);
    expect(last.estimatedMessagesTotal).not.toBeNull();
    // estimatedTotal a été étiré de 100 → ≥ 150 (pas de barre > 100 %).
    expect(last.estimatedMessagesTotal).toBeGreaterThanOrEqual(150);
  });
});

describe('ExportRunner — arrêts nets (export discret)', () => {
  const STOPS = ['auth', 'refused', 'blocked', 'rate-limited', 'no-tab', 'no-client'] as const;

  for (const kind of STOPS) {
    it(`${kind} sur getMessages → run en pause, stopReason ${kind}, aucun autre salon tenté`, async () => {
      const ch2: RawChannel = { id: 'c2', type: 0, name: 'deux' };
      const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [channel, ch2], OPTS);
      const calls: string[] = [];
      const api = {
        getMessages: async (channelId: string): Promise<RawMessage[]> => {
          calls.push(channelId);
          throw new DiscordApiError(kind, 0, 'stop');
        },
        downloadAsset: async (): Promise<Blob | null> => null,
        ...NULL_SEARCH,
      } as unknown as DiscordApi;

      const status = await new ExportRunner(api, store).run(runId);

      expect(status).toBe('paused');
      const run = await store.getRun(runId);
      expect(run?.status).toBe('paused');
      expect(run?.stopReason).toBe(kind);
      expect(run?.error).toBeTruthy();
      expect(calls).toEqual(['c1']); // un seul appel, pas de relance
    });
  }

  it('arrêt net pendant le pré-comptage → pause, aucune pagination', async () => {
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [channel], OPTS);
    let paginated = false;
    const api = {
      getMessages: async (): Promise<RawMessage[]> => { paginated = true; return []; },
      downloadAsset: async (): Promise<Blob | null> => null,
      searchMessageCount: async (): Promise<number | null> => {
        throw new DiscordApiError('refused', 403, 'captcha');
      },
      searchDmMessageCount: async (): Promise<number | null> => null,
    } as unknown as DiscordApi;

    expect(await new ExportRunner(api, store).run(runId)).toBe('paused');
    expect((await store.getRun(runId))?.stopReason).toBe('refused');
    expect(paginated).toBe(false);
  });

  it('reprise après un arrêt net : la raison périmée est effacée', async () => {
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [channel], OPTS);
    let fail = true;
    const api = {
      getMessages: async (): Promise<RawMessage[]> => {
        if (fail) throw new DiscordApiError('no-tab', 0, 'onglet fermé');
        return [];
      },
      downloadAsset: async (): Promise<Blob | null> => null,
      ...NULL_SEARCH,
    } as unknown as DiscordApi;
    const runner = new ExportRunner(api, store);
    expect(await runner.run(runId)).toBe('paused');
    expect((await store.getRun(runId))?.stopReason).toBe('no-tab');
    fail = false;
    expect(await runner.run(runId)).toBe('completed');
    expect((await store.getRun(runId))?.stopReason).toBeUndefined();
  });

  it('arrêt net sur une réaction → remonte (pas avalé), curseur intact', async () => {
    const runId = await planGuildExport(
      store, { id: 'g1', name: 'G' }, [channel], { ...OPTS, includeReactionUsers: true },
    );
    const msg = { ...fakeMessage('5'), reactions: [{ count: 1, emoji: { id: null, name: '👍' } }] } as RawMessage;
    const api = {
      getMessages: async (): Promise<RawMessage[]> => [msg],
      getReactions: async () => { throw new DiscordApiError('rate-limited', 429, 'trop vite'); },
      downloadAsset: async (): Promise<Blob | null> => null,
      ...NULL_SEARCH,
    } as unknown as DiscordApi;

    expect(await new ExportRunner(api, store).run(runId)).toBe('paused');
    expect((await store.getChannel(runId, 'c1'))?.cursor).toBeNull();
  });

  it('rythme discret (preciseCount false) : une seule recherche par salon plafonné', async () => {
    const CH: RawChannel = { id: 'c1', type: 0, name: 'big' };
    let searches = 0;
    const api = {
      getMessages: async () => [],
      downloadAsset: async () => null,
      getChannel: async () => ({ id: 'c1', type: 0, last_message_id: '9999999999999' }),
      searchMessageCount: async () => { searches += 1; return 8000; },
      searchDmMessageCount: async () => null,
    } as unknown as DiscordApi;
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [CH], OPTS);
    await new ExportRunner(api, store, {}, { preciseCount: false }).run(runId);
    expect(searches).toBe(1);
  });

  it('comptage connu du pré-vol : aucune recherche refaite au lancement', async () => {
    const CH: RawChannel = { id: 'c1', type: 0, name: 'petit' };
    const CH2: RawChannel = { id: 'c2', type: 0, name: 'inconnu' };
    const searched: string[] = [];
    const api = {
      getMessages: async () => [],
      downloadAsset: async () => null,
      searchMessageCount: async (_g: string, id: string) => { searched.push(id); return 42; },
      searchDmMessageCount: async () => null,
    } as unknown as DiscordApi;
    const runId = await planGuildExport(store, { id: 'g1', name: 'G' }, [CH, CH2], OPTS);
    const events: ProgressSnapshot[] = [];
    await new ExportRunner(api, store, { onProgress: (e) => events.push(e) }, {
      preciseCount: false,
      knownCount: (id) => (id === 'c1' ? 120 : undefined),
    }).run(runId);
    expect(searched).toEqual(['c2']);
    expect(events[0]?.estimatedMessagesTotal).toBe(162);
  });
});

describe('reprise et découverte différée', () => {
  const guild = { id: 'g', name: 'serveur' };
  const threads = { ...OPTS, includeThreads: true };

  it('ne recrée ni le plan supprimé pendant la découverte, ni ses fils', async () => {
    const id = await planGuildExport(store, guild, [channel], threads, true);
    const runner = new ExportRunner(fakeApi([]), store, {}, {
      discoverThreads: async (_, selected) => {
        await store.deleteRun(id);
        return [...selected, { id: 'f', type: 11, parent_id: channel.id }];
      },
    });
    const result = await runner.run(id).catch((e: unknown) => e);
    expect(await store.getRun(id)).toBeUndefined();
    expect(await store.getChannels(id)).toEqual([]);
    expect(result).toBe('paused');
  });

  it('supprimer depuis le contrôleur interrompt la découverte avant la recherche suivante', async () => {
    const pacer = instantPacer();
    const detached = vi.fn();
    vi.spyOn(pacer, 'subscribeWait').mockReturnValue(detached);
    const controller = new VespryController({ pacer });
    await controller.store.init();
    const api = fakeApi([]);
    controller.api = api;
    api.getMessages = async () => {
      await controller.deleteRun(controller.queue[0]!.runId);
      return [];
    };
    api.searchArchivedThreads = vi.fn(async () => ({ threads: [], hasMore: false }));
    await controller.enqueue(guild, [channel], ALL_MEDIA, { ...threads, partitionSize: 0, formats: ['json'] });
    await vi.waitFor(() => expect(detached).toHaveBeenCalledOnce());
    expect(api.searchArchivedThreads).not.toHaveBeenCalled();
    expect(controller.queue).toEqual([]);
  });

  it('retente une seule fois les échecs anciens même derrière le curseur, jamais un 403/404 CDN', async () => {
    const id = await planGuildExport(store, guild, [channel], OPTS);
    const messages = ['1', '2', '3', '4'].map((n) => fakeMessage(n, true));
    for (const m of messages) {
      const a = m.attachments[0]!;
      await store.putAsset({
        runId: id, channelId: channel.id, assetId: a.id, url: a.url,
        filename: a.filename, kind: 'image', status: 'failed',
      });
    }
    const fetch = vi.fn(async (url: string) => new Response('image', {
      status: url.endsWith('1.png') ? 200 : url.endsWith('2.png') ? 403 : url.endsWith('3.png') ? 404 : 503,
    }));
    vi.stubGlobal('fetch', fetch);
    try {
      const api = new DiscordApi({ transport: new FakeTransport([ok(messages.slice(1))]), pacer: instantPacer() });
      const runner = new ExportRunner(api, store, {}, { preCountFromChannels: 2 });
      expect(await runner.run(id)).toBe('completed');
      expect(fetch).toHaveBeenCalledTimes(4);
      expect((await store.getAssets(id)).map((a) => a.status)).toEqual(['done', 'failed', 'failed', 'failed']);
      fetch.mockClear();
      await runner.run(id);
      expect(fetch.mock.calls.map(([url]) => url)).toEqual(['https://cdn/4.png']);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([
    [500, 'completed', 2], [401, 'paused', 1], [403, 'paused', 1], [429, 'paused', 1],
  ] as const)('première page HTTP %i, seules les erreurs serveur sont récupérables', async (code, expected, reads) => {
    const id = await planGuildExport(store, guild, [channel], threads, true);
    const transport = new FakeTransport([status(code, {}, { retryAfterSec: 300 }), ok([fakeMessage('1')])]);
    const api = new DiscordApi({ transport, pacer: instantPacer() });
    const runner = new ExportRunner(api, store, {}, {
      preCountFromChannels: 2,
      discoverThreads: (_, selected, getMessages) => collectGuildThreads({
        getMessages, searchArchivedThreads: async () => ({ threads: [], hasMore: false }),
      }, selected),
    });
    expect(await runner.run(id)).toBe(expected);
    expect((await store.getRun(id))?.status).toBe(expected);
    expect(transport.calls).toHaveLength(reads);
    expect(await store.countMessages(id, channel.id)).toBe(code === 500 ? 1 : 0);
  });

  it('deux 500 laissent la découverte reprenable, un 403 local ne rejoue pas la page', async () => {
    const id = await planGuildExport(store, guild, [channel], threads, true);
    const transport = new FakeTransport([status(500), status(500), status(403, { code: 50001 })]);
    const api = new DiscordApi({ transport, pacer: instantPacer() });
    const runner = new ExportRunner(api, store, {}, {
      preCountFromChannels: 2,
      discoverThreads: (_, selected, getMessages) => collectGuildThreads({
        getMessages, searchArchivedThreads: async () => ({ threads: [], hasMore: false }),
      }, selected),
    });
    expect(await runner.run(id)).toBe('paused');
    expect(await store.getRun(id)).toMatchObject({ status: 'paused', threadsPending: true });
    expect(await runner.run(id)).toBe('partial');
    expect(transport.calls).toHaveLength(3);
  });

  it('borne la réutilisation à huit premières pages sans perdre de salon', async () => {
    const channels = Array.from({ length: 20 }, (_, i) => ({ ...channel, id: String(i) }));
    const id = await planGuildExport(store, guild, channels, threads, true);
    const api = fakeApi([]);
    const get = vi.fn(async (key: string) => [{ ...fakeMessage(key), channel_id: key }]);
    api.getMessages = get;
    const runner = new ExportRunner(api, store, {}, {
      discoverThreads: async (_, selected, read) => {
        for (const ch of selected) await read(ch.id);
        return selected;
      },
    });
    expect(await runner.run(id)).toBe('completed');
    expect(get).toHaveBeenCalledTimes(2 * channels.length - 8);
    expect((await store.getChannels(id)).every((ch) => ch.messageCount === 1)).toBe(true);
  });

  it('invalide immédiatement le temps restant pendant les deux longues attentes', async () => {
    const pacer = instantPacer();
    let wait: Parameters<typeof pacer.subscribeWait>[0] = () => {};
    vi.spyOn(pacer, 'subscribeWait').mockImplementation((listener) => {
      wait = listener;
      return () => {};
    });
    const controller = new VespryController({ pacer });
    await controller.store.init();
    const api = fakeApi([]);
    controller.api = api;
    api.searchMessageCount = async () => 200;
    const seen: (number | null | undefined)[] = [];
    api.getMessages = async (_, cursor) => {
      if (!cursor) return batch(1, 100);
      for (const reason of ['pace', 'rest', 'rate-limit'] as const) {
        wait(reason);
        seen.push(controller.toState().queue[0]?.etaMs);
      }
      throw new DiscordApiError('no-tab', 0, 'pause');
    };
    await controller.enqueue(guild, [channel], ALL_MEDIA, { ...OPTS, partitionSize: 0, formats: ['json'] }, 'schedule');
    await vi.waitFor(() => expect(controller.queue[0]?.status).toBe('paused'));
    expect(typeof seen[0]).toBe('number');
    expect(seen.slice(1)).toEqual([null, null]);
  });
});

describe('export incrémental : un plancher par salon', () => {
  const G = { id: 'g1', name: 'G' };
  const A: RawChannel = { id: 'a', type: 0, name: 'a' };
  const B: RawChannel = { id: 'b', type: 0, name: 'b' };
  const dated = (id: string, time: number): RawMessage => ({ ...batch(1, 1)[0]!, id, timestamp: new Date(time).toISOString() });
  const covered = async (chs: RawChannel[], createdAt: number, origin: 'user' | 'schedule' = 'schedule') => {
    const id = await planGuildExport(store, G, chs, OPTS, false, { origin });
    await store.patchRun(id, { status: 'completed', createdAt });
    for (const c of chs) await store.patchChannel(id, c.id, { status: 'done' });
  };

  it('un salon exporté à la main entre deux sauvegardes ne fait rien perdre aux autres', async () => {
    await covered([A, B], 1_000);
    await covered([A], 3_000, 'user');
    const { api } = perChannelApi({ a: [[dated('5', 4_000), dated('4', 2_000)]], b: [[dated('9', 2_000), dated('8', 500)]] });
    const id = await planGuildExport(store, G, [A, B], { ...OPTS, floors: 'all' });
    expect(await new ExportRunner(api, store).run(id)).toBe('completed');
    expect(await store.countMessages(id, 'a')).toBe(1);
    expect(await store.countMessages(id, 'b')).toBe(1); // le message de 2 000, perdu avant
  });

  it('un salon supprimé n’arrête pas les autres', async () => {
    const { api } = perChannelApi({ b: [[dated('9', 2_000)]] });
    const read = api.getMessages.bind(api);
    api.getMessages = async (id, ...rest) => {
      if (id === 'a') throw new DiscordApiError('not_found', 404, 'salon supprimé');
      return read(id, ...rest);
    };
    const id = await planGuildExport(store, G, [A, B], { ...OPTS, floors: 'backup' });
    expect(await new ExportRunner(api, store).run(id)).toBe('partial');
    expect(await store.countMessages(id, 'b')).toBe(1);
  });
});
