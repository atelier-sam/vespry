import { afterEach, describe, expect, it, vi } from 'vitest';
import { DiscordApi, SendCancelled } from './discord-api';
import { DiscordApiError, isStopError } from './types';
import { TransportError } from './transport';
import { FakeTransport, instantPacer, ok, status } from './test-fakes';

afterEach(() => {
  vi.unstubAllGlobals();
});

function apiWith(t: FakeTransport): DiscordApi {
  return new DiscordApi({ transport: t, pacer: instantPacer() });
}

describe('DiscordApi — émission', () => {
  it('passe par le transport, chemins sans version, jamais par fetch', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const t = new FakeTransport([ok([{ id: '1', name: 'G' }])]);
    expect(await apiWith(t).getGuilds()).toEqual([{ id: '1', name: 'G' }]);
    expect(t.calls).toEqual([{ method: 'GET', path: '/users/@me/guilds' }]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('une suppression en file annule le GET avant remise au transport', async () => {
    const t = new FakeTransport([ok([])]);
    const abort = new AbortController();
    const page = apiWith(t).getMessages('11', undefined, abort.signal);
    abort.abort();
    await expect(page).rejects.toMatchObject({ name: 'AbortError' });
    expect(t.calls).toHaveLength(0);
  });

  it('une suppression après remise au transport ne masque pas un arrêt', async () => {
    const abort = new AbortController();
    const t = new FakeTransport([() => {
      abort.abort();
      return new TransportError('timeout', 'sans réponse');
    }]);
    const api = apiWith(t);
    await expect(api.getMessages('11', undefined, abort.signal)).rejects.toMatchObject({ kind: 'refused' });
    expect(api.haltedBy?.kind).toBe('refused');
    expect(t.calls).toHaveLength(1);
  });

  it('getMessages construit le curseur before', async () => {
    const t = new FakeTransport([ok([])]);
    await apiWith(t).getMessages('11', '12345');
    expect(t.calls[0]?.path).toBe('/channels/11/messages?before=12345&limit=100');
  });

  it('searchArchivedThreads : requête identique au navigateur de fils du client', async () => {
    const t = new FakeTransport([ok({ threads: [{ id: '7', type: 11 }], has_more: true })]);
    const res = await apiWith(t).searchArchivedThreads('11', 25);
    expect(t.calls[0]?.path).toBe(
      '/channels/11/threads/search?archived=true&sort_by=last_message_time&sort_order=desc&limit=25&offset=25',
    );
    expect(res).toEqual({ threads: [{ id: '7', type: 11 }], hasMore: true });
  });

  it('un salon à la fois : deux appels concurrents ne sont jamais en vol ensemble', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const t = new FakeTransport([], () => ok([]));
    const slow = {
      send: async (req: Parameters<FakeTransport['send']>[0]) => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 5));
        inFlight -= 1;
        return t.send(req);
      },
    };
    const api = new DiscordApi({ transport: slow, pacer: instantPacer() });
    api.bindUser('42');
    await Promise.all([api.getMessages('1'), api.getMessages('2'), api.deleteOwnMessage('3', '4')]);
    expect(maxInFlight).toBe(1);
  });
});

describe('DiscordApi — politique d\'erreurs', () => {
  it('429 court : attend, ralentit le Pacer, puis réussit', async () => {
    const pacer = instantPacer();
    const t = new FakeTransport([status(429, { retry_after: 1 }, { retryAfterSec: 1 }), ok([])]);
    const api = new DiscordApi({ transport: t, pacer });
    await api.getGuilds();
    expect(t.calls).toHaveLength(2);
    expect(pacer.snapshot().slowdown).toBeGreaterThan(1);
  });

  it('429 répété : arrêt net rate-limited (pas de rafale)', async () => {
    const r429 = status(429, { retry_after: 1 }, { retryAfterSec: 1 });
    const t = new FakeTransport([r429, r429, r429, ok([])]);
    await expect(apiWith(t).getGuilds()).rejects.toMatchObject({ kind: 'rate-limited' });
    expect(t.calls).toHaveLength(3);
  });

  it('429 avec retry_after > 60 s : arrêt immédiat', async () => {
    const t = new FakeTransport([status(429, { retry_after: 300 }, { retryAfterSec: 300 })]);
    await expect(apiWith(t).getGuilds()).rejects.toMatchObject({ kind: 'rate-limited' });
    expect(t.calls).toHaveLength(1);
  });

  it('401 → auth (arrêt)', async () => {
    const t = new FakeTransport([status(401, { message: 'no' })]);
    const err = await apiWith(t).getCurrentUser().catch((e: unknown) => e);
    expect(err).toMatchObject({ name: 'DiscordApiError', kind: 'auth' });
    expect(isStopError(err)).toBe(true);
  });

  it('403 Missing Access (50001) → forbidden, salon ignoré, pas un arrêt', async () => {
    const t = new FakeTransport([status(403, { code: 50001, message: 'Missing Access' })]);
    const err = await apiWith(t).getGuildChannels('1').catch((e: unknown) => e);
    expect(err).toMatchObject({ kind: 'forbidden' });
    expect(isStopError(err)).toBe(false);
  });

  it('403 sans code d\'accès → refused (arrêt)', async () => {
    const t = new FakeTransport([status(403, { code: 40002, message: 'verify' })]);
    await expect(apiWith(t).getGuilds()).rejects.toMatchObject({ kind: 'refused' });
  });

  it('captcha demandé → refused, jamais contourné', async () => {
    const t = new FakeTransport([status(400, { captcha_key: ['captcha-required'], captcha_sitekey: 'x' })]);
    await expect(apiWith(t).getGuilds()).rejects.toMatchObject({ kind: 'refused' });
    expect(t.calls).toHaveLength(1);
  });

  it('page non-JSON (Cloudflare) → blocked', async () => {
    const t = new FakeTransport([{ status: 503, body: null, nonJson: true }]);
    await expect(apiWith(t).getGuilds()).rejects.toMatchObject({ kind: 'blocked' });
  });

  it('pannes du transport : no-tab, no-client, timeout→refused', async () => {
    const cases: [TransportError, string][] = [
      [new TransportError('no-tab', 'x'), 'no-tab'],
      [new TransportError('no-client-headers', 'x'), 'no-client'],
      [new TransportError('timeout', 'x'), 'refused'],
    ];
    for (const [e, kind] of cases) {
      const t = new FakeTransport([e]);
      await expect(apiWith(t).getGuilds()).rejects.toMatchObject({ kind });
    }
  });

  it('500 → unknown', async () => {
    const t = new FakeTransport([status(500, { message: 'oops' })]);
    await expect(apiWith(t).getGuilds()).rejects.toMatchObject({ kind: 'unknown', status: 500 });
  });

  it('search : erreur non fatale → null, arrêt net → remonte', async () => {
    const soft = new FakeTransport([status(403, { code: 50001 })]);
    expect(await apiWith(soft).searchMessageCount('1', '2')).toBeNull();
    const hard = new FakeTransport([status(401, {})]);
    await expect(apiWith(hard).searchMessageCount('1', '2')).rejects.toBeInstanceOf(DiscordApiError);
  });
});

describe('DiscordApi — ménage', () => {
  const bound = (t: FakeTransport): DiscordApi => {
    const api = apiWith(t);
    api.bindUser('42');
    return api;
  };

  it('sans compte lié, aucune écriture ne part', async () => {
    const t = new FakeTransport([], status(204));
    const api = apiWith(t);
    await expect(api.deleteOwnMessage('11', '22')).rejects.toMatchObject({ kind: 'auth' });
    await expect(api.editOwnMessage('11', '22', 'x')).rejects.toMatchObject({ kind: 'auth' });
    await expect(api.removeOwnReaction('11', '22', { id: null, name: '👍' })).rejects.toMatchObject({ kind: 'auth' });
    expect(t.calls).toEqual([]);
  });

  it('DELETE sur le bon chemin, 204 accepté ; un 404 remonte', async () => {
    const t = new FakeTransport([status(204), status(404, { code: 10008 })]);
    const api = bound(t);
    await api.deleteOwnMessage('11', '22');
    expect(t.calls).toEqual([{ method: 'DELETE', path: '/channels/11/messages/22', asUser: '42' }]);
    await expect(api.deleteOwnMessage('11', '22')).rejects.toMatchObject({ kind: 'not_found', code: 10008 });
  });

  it('403 Missing Permissions → forbidden', async () => {
    await expect(bound(new FakeTransport([status(403, { code: 50013 })])).deleteOwnMessage('11', '22'))
      .rejects.toMatchObject({ kind: 'forbidden', status: 403 });
  });

  it('`beforeSend` faux au moment d\'émettre : rien ne part', async () => {
    const t = new FakeTransport([], status(204));
    await expect(bound(t).deleteOwnMessage('11', '22', undefined, () => false)).rejects.toBeInstanceOf(SendCancelled);
    expect(t.calls).toEqual([]);
  });

  it('refus propre à un message (fil archivé) : forbidden avec son code, pas d\'arrêt', async () => {
    const api = bound(new FakeTransport([status(400, { code: 50083 })]));
    await expect(api.deleteOwnMessage('11', '22')).rejects.toMatchObject({ kind: 'forbidden', code: 50083 });
    expect(api.haltedBy).toBeNull();
  });

  it('le même code sur une lecture reste un refus du compte', async () => {
    await expect(bound(new FakeTransport([status(403, { code: 50083 })])).getGuilds()).rejects.toMatchObject({ kind: 'refused' });
  });

  it('recherche illisible : erreur, jamais « aucun résultat »', async () => {
    await expect(bound(new FakeTransport([ok({})])).searchOwnMessages({ authorId: '42', guildId: '1' }))
      .rejects.toMatchObject({ kind: 'unknown' });
  });
});

describe('DiscordApi — médias CDN', () => {
  it('refuse une URL API dissimulée dans un média et ne suit aucun renvoi', async () => {
    const fetch = vi.fn(async () => new Response('png'));
    vi.stubGlobal('fetch', fetch);
    const api = apiWith(new FakeTransport());
    expect(await api.downloadAsset('https://discord.com/api/v9/users/@me')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    await api.downloadAsset('https://cdn.discordapp.com/x.png');
    expect(fetch).toHaveBeenCalledWith('https://cdn.discordapp.com/x.png', {
      signal: expect.any(AbortSignal), redirect: 'error',
    });
  });

  it('downloadAsset renvoie null sur échec (CDN signé, sans identité)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    const t = new FakeTransport();
    expect(await apiWith(t).downloadAsset('https://cdn.discordapp.com/x.png')).toBeNull();
    expect(t.calls).toHaveLength(0);
  });
});

// Relecture Codex H3/H4 (06/11/2026) : un refus de Discord arrête TOUT, pas
// seulement la tâche qui l'a reçu.
describe('DiscordApi — verrou d\'arrêt', () => {
  it('après un refus, plus aucune requête ne part, quelle que soit la route', async () => {
    const t = new FakeTransport([status(403, { code: 0 })], () => ok([]));
    const api = apiWith(t);
    api.bindUser('42');
    await expect(api.getMessages('1')).rejects.toMatchObject({ kind: 'refused' });
    await expect(api.getGuilds()).rejects.toMatchObject({ kind: 'refused' });
    await expect(api.deleteOwnMessage('1', '2')).rejects.toMatchObject({ kind: 'refused' });
    // Un appelant qui « tolère » l'échec (pré-comptage) ne relance pas non plus.
    await expect(api.searchMessageCount('9', '1')).rejects.toMatchObject({ kind: 'refused' });
    expect(t.calls).toHaveLength(1);
    expect(api.haltedBy?.kind).toBe('refused');
  });

  it('une requête déjà en file derrière le refus ne part pas', async () => {
    const t = new FakeTransport([status(401, {})], () => ok([]));
    const api = apiWith(t);
    api.bindUser('42');
    const [a, b] = await Promise.allSettled([api.getMessages('1'), api.deleteOwnMessage('1', '2')]);
    expect(a).toMatchObject({ status: 'rejected', reason: { kind: 'auth' } });
    expect(b).toMatchObject({ status: 'rejected', reason: { kind: 'auth' } });
    expect(t.calls).toHaveLength(1);
  });

  it('clearHalt (geste de l\'utilisateur) rouvre le client', async () => {
    const t = new FakeTransport([status(429, {}, { retryAfterSec: 3600 })], () => ok([]));
    const api = apiWith(t);
    await expect(api.getGuilds()).rejects.toMatchObject({ kind: 'rate-limited' });
    api.clearHalt();
    await expect(api.getGuilds()).resolves.toEqual([]);
    expect(t.calls).toHaveLength(2);
  });

  it('une panne locale (pas d\'onglet) ne verrouille pas', async () => {
    const t = new FakeTransport([], () => ok([]));
    let first = true;
    const flaky = {
      send: async (req: Parameters<FakeTransport['send']>[0]) => {
        if (first) { first = false; throw new TransportError('no-tab', 'x'); }
        return t.send(req);
      },
    };
    const api = new DiscordApi({ transport: flaky, pacer: instantPacer() });
    await expect(api.getGuilds()).rejects.toMatchObject({ kind: 'no-tab' });
    expect(api.haltedBy).toBeNull();
    await expect(api.getGuilds()).resolves.toEqual([]);
  });
});

describe('DiscordApi — compte lié (Codex H5)', () => {
  it('bindUser : chaque requête porte asUser', async () => {
    const t = new FakeTransport([], () => ok([]));
    const api = apiWith(t);
    await api.getGuilds();
    api.bindUser('42');
    await api.getMessages('1');
    expect(t.calls[0]).toEqual({ method: 'GET', path: '/users/@me/guilds' });
    expect(t.calls[1]).toMatchObject({ asUser: '42' });
  });

  it('onglet d\'un autre compte → arrêt auth, verrouillé', async () => {
    const t = new FakeTransport([new TransportError('wrong-account', 'x')], () => ok([]));
    const api = apiWith(t);
    api.bindUser('42');
    await expect(api.deleteOwnMessage('1', '2')).rejects.toMatchObject({ kind: 'auth' });
    expect(api.haltedBy?.kind).toBe('auth');
  });
});
