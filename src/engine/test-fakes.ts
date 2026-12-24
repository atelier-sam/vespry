/**
 * Doublures de test partagées : transport scripté et Pacer sans attente.
 * Importé uniquement par des fichiers `*.test.ts`.
 */
import { Pacer, type PacerDeps, type PaceMode } from './pacer';
import { isAllowedRequest, type DiscordTransport, type TransportRequest, type TransportResponse } from './transport';
import { snowflakeAt } from './cleanup-types';
import type { RawChannel, RawMessage } from './types';

/** Pacer qui n'attend jamais (horloge qui avance d'1 ms par lecture). */
export function instantPacer(mode: PaceMode = 'discreet'): Pacer {
  let t = 0;
  const deps: PacerDeps = {
    now: () => (t += 1),
    sleep: async () => {},
    random: () => 0,
  };
  return new Pacer(mode, deps);
}

export type Scripted = TransportResponse | Error | ((req: TransportRequest) => TransportResponse | Error);

/** Transport qui rejoue des réponses, et note chaque requête reçue. */
export class FakeTransport implements DiscordTransport {
  readonly calls: TransportRequest[] = [];
  private readonly queue: Scripted[];

  constructor(responses: Scripted[] = [], private readonly fallback?: Scripted) {
    this.queue = [...responses];
  }

  async send(req: TransportRequest): Promise<TransportResponse> {
    this.calls.push(req);
    const next = this.queue.shift() ?? this.fallback;
    if (next === undefined) throw new Error(`FakeTransport : aucune réponse pour ${req.method} ${req.path}`);
    const out = typeof next === 'function' ? next(req) : next;
    if (out instanceof Error) throw out;
    return out;
  }
}

export const ok = (body: unknown, status = 200): TransportResponse => ({ status, body, nonJson: false });
export const status = (code: number, body: unknown = null, extra: Partial<TransportResponse> = {}): TransportResponse => ({
  status: code, body, nonJson: false, ...extra,
});

export const ME = '123456789012345678';
export const OTHER = '876543210987654321';
export const T0 = Date.UTC(2026, 0, 1);

/** Message posté `n` minutes après `T0` ; son id porte cette date, comme chez Discord. */
export function msg(n: number, over: Partial<RawMessage> = {}): RawMessage {
  const at = T0 + n * 60_000;
  return {
    id: snowflakeAt(at), type: 0, channel_id: '11', author: { id: ME, username: 'moi' }, content: `texte ${n}`,
    timestamp: new Date(at).toISOString(), pinned: false, attachments: [], embeds: [], ...over,
  };
}

/**
 * Petit Discord en mémoire : recherche, historique, suppression, réécriture,
 * réactions. Refuse toute requête hors liste blanche, comme le vrai pont.
 */
export class FakeDiscord implements DiscordTransport {
  readonly calls: TransportRequest[] = [];
  /** Réponse à la place de la normale (panne, refus…) ; undefined = normale. */
  hook: ((req: TransportRequest) => TransportResponse | Error | undefined | Promise<TransportResponse | Error | undefined>) | null = null;
  /** La recherche ignore les filtres et rend tout, messages des autres compris. */
  sloppySearch = false;
  maxInFlight = 0;
  private inFlight = 0;

  constructor(public messages: RawMessage[], public channels: RawChannel[] = [{ id: '11', type: 0, name: 'général' }], public user = ME) {}

  get writes(): TransportRequest[] {
    return this.calls.filter((c) => c.method !== 'GET');
  }

  async send(req: TransportRequest): Promise<TransportResponse> {
    const allowed: boolean = isAllowedRequest(req);
    if (!allowed) throw new Error(`hors liste blanche : ${req.method} ${req.path}`);
    this.calls.push(structuredClone(req));
    this.inFlight += 1;
    this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
    try {
      await Promise.resolve();
      const forced = await this.hook?.(req);
      if (forced instanceof Error) throw forced;
      return forced ?? this.answer(req);
    } finally {
      this.inFlight -= 1;
    }
  }

  private answer(req: TransportRequest): TransportResponse {
    const url = new URL(req.path, 'https://x.invalid');
    const q = url.searchParams;
    const path = url.pathname;
    if (path === '/users/@me') return ok({ id: this.user, username: 'moi' });
    if (path === '/users/@me/guilds') return ok([{ id: '1', name: 'Serveur' }]);
    if (/^\/guilds\/\d+\/channels$/.test(path)) return ok(this.channels);
    if (path.endsWith('/threads/search')) return ok({ threads: [], has_more: false });
    const newestFirst = [...this.messages].sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? 1 : -1));
    const below = (id: string | null) => (m: RawMessage): boolean => !id || BigInt(m.id) < BigInt(id);
    if (path.endsWith('/messages/search')) {
      const inDm = /^\/channels\/(\d+)/.exec(path)?.[1];
      const hits = newestFirst.filter(below(q.get('max_id'))).filter((m) => this.sloppySearch || (
        (!q.get('author_id') || m.author.id === q.get('author_id'))
        && m.channel_id === (inDm ?? q.get('channel_id') ?? m.channel_id)
        && (!q.get('min_id') || BigInt(m.id) > BigInt(q.get('min_id') as string))
        && m.content.includes(q.get('content') ?? '')
        && (q.get('has') !== 'file' || m.attachments.length > 0)
        && (q.get('has') !== 'link' || m.content.includes('http'))));
      const from = Number(q.get('offset') ?? 0);
      const page = hits.slice(from, from + 25).map(({ reactions: _none, ...m }) => [m]);
      return ok({ total_results: hits.length, messages: page });
    }
    const one = /^\/channels\/(\d+)\/messages(?:\/(\d+))?(\/reactions\/([^/]+)\/@me)?$/.exec(path);
    if (!one) return status(501);
    const [, channelId, messageId, reaction, emoji] = one;
    if (!messageId) {
      return ok(newestFirst.filter((m) => m.channel_id === channelId).filter(below(q.get('before'))).slice(0, 100));
    }
    const m = this.messages.find((x) => x.id === messageId && x.channel_id === channelId);
    if (!m) return status(404, { code: 10008 });
    if (reaction) {
      const key = decodeURIComponent(emoji ?? '');
      m.reactions = (m.reactions ?? []).filter((r) => (r.emoji.id ? `${r.emoji.name}:${r.emoji.id}` : r.emoji.name) !== key);
      return status(204);
    }
    if (req.method === 'DELETE') {
      this.messages = this.messages.filter((x) => x !== m);
      return status(204);
    }
    if (req.method === 'PATCH') m.content = req.body?.content ?? '';
    return ok(m);
  }
}
