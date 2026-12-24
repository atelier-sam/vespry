import { describe, expect, it } from 'vitest';
import type { QueueItemView } from '../../messaging';
import type { RawChannel } from '../../engine/types';
import { channelsToCopy, copyStep } from './cleanup-copy';

const ch = (id: string, type = 0): RawChannel & { name: string } => ({ id, type, name: `salon ${id}` });
const GUILD = { kind: 'guild' as const, guildId: '1', guildName: 'Serveur' };

describe('salons copiés avant un ménage', () => {
  it('tout le serveur : les fils et vocaux où le plan a trouvé des messages en font partie', () => {
    const ids = channelsToCopy({ ...GUILD, channels: 'all' }, [ch('1'), ch('9', 11)], [ch('1'), ch('2')]).map((c) => c.id);
    expect(ids).toEqual(['1', '2', '9']);
  });

  it('liste choisie : exactement celle du plan, même si l\'écran n\'en montre qu\'une partie', () => {
    const copy = channelsToCopy({ ...GUILD, channels: [ch('1'), ch('3')] }, [], [{ ...ch('1'), topic: 'sujet' }, ch('2')]);
    expect(copy.map((c) => c.id)).toEqual(['1', '3']);
    expect(copy[0]?.topic).toBe('sujet');
  });
});

describe('le ménage ne part qu\'après une copie complète', () => {
  const done = {
    status: 'completed', attachmentsFailed: 0, zipReady: true, zipPacking: false,
  } as QueueItemView;

  it('complète et archive prête → on y va', () => {
    expect(copyStep(done, false)).toBe('go');
  });

  it('en cours, en pause, ou archive en fabrication → on attend', () => {
    for (const status of ['in_progress', 'paused']) expect(copyStep({ ...done, status }, true)).toBe('wait');
    expect(copyStep({ ...done, zipReady: false, zipPacking: true }, true)).toBe('wait');
    expect(copyStep({ ...done, zipReady: false }, false)).toBe('wait');
  });

  it('partielle, échouée, pièce jointe manquante ou non comptée, archive ratée → rien ne part', () => {
    for (const status of ['partial', 'failed']) expect(copyStep({ ...done, status }, false)).toBe('abort');
    expect(copyStep({ ...done, attachmentsFailed: 1 }, false)).toBe('abort');
    const { attachmentsFailed: _unknown, ...uncounted } = done;
    expect(copyStep(uncounted as QueueItemView, false)).toBe('abort');
    expect(copyStep({ ...done, zipReady: false }, true)).toBe('abort');
  });
});
