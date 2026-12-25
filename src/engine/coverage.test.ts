import { describe, expect, it } from 'vitest';
import { coveredUntil } from './coverage';
import type { ChannelProgress, ExportRun } from './checkpoint-types';
import { ALL_MEDIA } from './checkpoint-types';

type Ch = [id: string, status?: ChannelProgress['status'], sinceMs?: number];
const at = (createdAt: number, chs: Ch[], over: Partial<ExportRun> & { since?: number; filtered?: boolean } = {}) => {
  const { since, filtered, ...run } = over;
  return {
    run: {
      id: `r${createdAt}`, guildId: 'g', guildName: 'G', status: 'completed', createdAt, updatedAt: createdAt,
      options: {
        includeThreads: false, media: ALL_MEDIA, zoneMode: 'any', formats: ['html'],
        zones: filtered ? [{ kind: 'pinned' }] : [], ...(since !== undefined && { sinceMs: since }),
      },
      ...run,
    } as ExportRun,
    channels: chs.map(([channelId, status = 'done', sinceMs]) => ({
      runId: `r${createdAt}`, channelId, name: channelId, category: null, type: 0, status, cursor: null, messageCount: 1,
      ...(sinceMs !== undefined && { sinceMs }),
    })),
  };
};
const got = (h: ReturnType<typeof at>[], scope: 'all' | 'backup' = 'all') => Object.fromEntries(coveredUntil(h, scope));

describe('coveredUntil', () => {
  it('exporter un seul salon n’avance pas les autres', () => {
    expect(got([at(100, [['a'], ['b']]), at(300, [['a', 'done', 100]])])).toEqual({ a: 300, b: 100 });
  });
  it('un salon en échec garde sa dernière date sûre', () => {
    expect(got([at(100, [['a'], ['b']]), at(200, [['a', 'done', 100], ['b', 'partial', 100]], { status: 'partial' })]))
      .toEqual({ a: 200, b: 100 });
  });
  it('un trou laissé par une ancienne version est repris depuis son début', () => {
    // lundi 100 : tout ; mercredi 300 : `a` seul ; jeudi 400 : tout, mais depuis 300 (l'ancien calcul).
    expect(got([at(100, [['a'], ['b']]), at(300, [['a']], { since: 100 }), at(400, [['a'], ['b']], { since: 300 })]))
      .toEqual({ a: 400, b: 100 });
  });
  it('salon jamais lu en entier, export filtré, run interrompu : rien de sûr', () => {
    expect(got([at(100, [['a']], { since: 50 }), at(200, [['b']], { filtered: true }), at(300, [['c']], { status: 'paused' })]))
      .toEqual({});
  });
  it('même filtre : la suite continue ; premier export d’une sauvegarde : compte tel quel', () => {
    const pinned = { zones: [{ kind: 'pinned' as const }], zoneMode: 'any' as const };
    expect(Object.fromEntries(coveredUntil([at(100, [['a']], { filtered: true })], 'all', pinned))).toEqual({ a: 100 });
    expect(got([at(100, [['a']], { filtered: true, since: 50, baseline: true, origin: 'schedule' })], 'backup')).toEqual({ a: 100 });
    expect(got([at(100, [['a']], { filtered: true, baseline: true, origin: 'schedule' })], 'all')).toEqual({});
  });
  it('la suite des sauvegardes ignore les exports faits à la main', () => {
    const h = [at(100, [['a']], { origin: 'schedule' }), at(200, [['a']], { origin: 'user' })];
    expect(got(h, 'backup')).toEqual({ a: 100 });
    expect(got(h)).toEqual({ a: 200 });
  });
  it('« médias seuls » ne compte pas pour une suite qui garde les messages', () => {
    const media = at(100, [['a']]);
    media.run.options.formats = ['media'];
    expect(got([media])).toEqual({});
    expect(Object.fromEntries(coveredUntil([media], 'all', { zones: [], zoneMode: 'any', formats: ['media'] }))).toEqual({ a: 100 });
  });
  it('une sauvegarde d’avant la mise à jour compte encore', () => {
    expect(got([at(100, [['a']])], 'backup')).toEqual({ a: 100 });
  });
});
