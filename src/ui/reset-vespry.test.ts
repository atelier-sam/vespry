/** La réinitialisation efface aussi les ménages, et arrête celui qui tourne. */
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, expect, it, vi } from 'vitest';
import { CleanupStore } from '../engine/cleanup-store';
import { resetAllVespryData } from './reset-vespry';

afterEach(() => { vi.unstubAllGlobals(); });

it('efface la base des ménages sans rester bloquée, et prévient le moteur', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('chrome', { storage: { local: { get: async () => ({}), remove: async () => {} } } });
  const store = new CleanupStore();
  await store.init();
  const wiped = vi.fn();
  store.onWiped = wiped;
  const r = await resetAllVespryData();
  expect(r.ok).toBe(true);
  expect(r.blocked).toBeUndefined();
  expect(wiped).toHaveBeenCalledTimes(1);
  expect((await indexedDB.databases()).map((d) => d.name)).toEqual([]);
});
