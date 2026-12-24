import { describe, expect, it, vi } from 'vitest';
import type { QueueItemView } from '../../messaging';
import type { RawChannel } from '../../engine/types';
import { channelsToCopy, copyStep, saveThenStart } from './cleanup-copy';

const ch = (id: string, type = 0): RawChannel & { name: string } => ({ id, type, name: `salon ${id}` });
describe('salons copiés avant un ménage', () => {
  it('ceux où le plan a trouvé des messages, fils compris, et aucun autre', () => {
    const copy = channelsToCopy([ch('1'), ch('9', 11)], [{ ...ch('1'), topic: 'sujet' }, ch('2')]);
    expect(copy.map((c) => c.id)).toEqual(['1', '9']);
    expect(copy[0]?.topic).toBe('sujet');
  });
});

describe('la copie s\'enregistre AVANT la première suppression', () => {
  const start = () => vi.fn(async (): Promise<'state' | null> => null);

  it('fichier entier : le ménage part, après l\'enregistrement', async () => {
    const go = start();
    let saved: (ok: boolean) => void = () => {};
    const run = saveThenStart(() => new Promise<boolean>((r) => { saved = r; }), () => true, go);
    await new Promise((r) => setTimeout(r, 5));
    expect(go).not.toHaveBeenCalled();
    saved(true);
    expect(await run).toBeNull();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('enregistrement refusé ou en panne : rien ne part, et on le dit', async () => {
    const go = start();
    expect(await saveThenStart(async () => false, () => true, go)).toBe('copy');
    expect(await saveThenStart(async () => { throw new Error('panne'); }, () => true, go)).toBe('copy');
    expect(go).not.toHaveBeenCalled();
  });

  it('abandon ou écran fermé pendant l\'enregistrement : rien ne part', async () => {
    const go = start();
    expect(await saveThenStart(async () => true, () => false, go)).toBeNull();
    expect(go).not.toHaveBeenCalled();
  });

  it('refus du moteur : son code remonte', async () => {
    expect(await saveThenStart(async () => true, () => true, async () => 'state' as const)).toBe('state');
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
