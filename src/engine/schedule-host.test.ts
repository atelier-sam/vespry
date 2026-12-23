import { describe, expect, it } from 'vitest';
import { runDueSchedule, syncSchedule, type FireOutcome, type FireResult } from './schedule-host';
import { SCHEDULE_STORAGE_KEY, type ScheduledExport } from './scheduler';

const at = (day: number, h: number, m = 0): number => Date.UTC(2026, 11, day, h, m);
const base: ScheduledExport = { guildId: 'g', guildName: 'G', frequency: 'daily', hourUtc: 20, startedAt: at(1, 10) };

function host(schedule: ScheduledExport, outcomes: FireOutcome[] = []) {
  const box: Record<string, unknown> = { [SCHEDULE_STORAGE_KEY]: schedule };
  const h = {
    clock: at(1, 10), fired: 0, missing: [] as string[], told: [] as string[], alarm: undefined as number | undefined,
    get saved() { return box[SCHEDULE_STORAGE_KEY] as ScheduledExport; },
    storage: {
      get: async () => ({ ...box }), set: async (v: Record<string, unknown>) => { Object.assign(box, v); },
      remove: async () => { delete box[SCHEDULE_STORAGE_KEY]; },
    },
    alarms: { create: (_: string, i: { when?: number }) => { h.alarm = i.when; }, clear: async () => { h.alarm = undefined; return true; } },
    fire: async (): Promise<FireResult> => { h.fired += 1; return { outcome: outcomes.shift() ?? 'queued', missing: h.missing }; },
    notify: (o: string) => { h.told.push(o); },
    now: () => h.clock,
  };
  return h;
}

describe('sauvegarde planifiée', () => {
  it('hebdomadaire : une par semaine, le même jour, même en redémarrant tous les matins et tous les soirs', async () => {
    const h = host({ ...base, frequency: 'weekly' });
    const days: number[] = [];
    for (let day = 1; day <= 22; day += 1) {
      for (const hour of [8, 20, 23]) {
        h.clock = at(day, hour, 1);
        if (h.clock < at(1, 10)) continue;
        const before = h.fired;
        await syncSchedule(h);
        await runDueSchedule(h, 'startup');
        if (h.fired > before) days.push(day);
      }
    }
    expect(days).toEqual([1, 8, 15, 22]);
  });
  it('ordinateur éteint à l’heure dite : la sauvegarde part au démarrage suivant, une fois', async () => {
    const h = host({ ...base, lastFiredAt: at(1, 20) });
    h.clock = at(3, 9);
    await runDueSchedule(h, 'startup');
    await runDueSchedule(h, 'tab');
    expect(h.fired).toBe(1);
  });
  it('sans onglet Discord : attend, puis part à l’ouverture ; deux onglets n’en lancent qu’une', async () => {
    const h = host(base, ['no-tab']);
    h.clock = at(1, 20);
    await runDueSchedule(h, 'alarm');
    expect(h.told).toEqual(['no-tab']);
    h.clock = at(1, 21);
    await Promise.all([runDueSchedule(h, 'tab'), runDueSchedule(h, 'tab')]);
    expect(h.fired).toBe(2);
    expect(h.saved.lastFiredAt).toBe(at(1, 21));
  });
  it('serveur supprimé : un seul message, plus aucune requête, plus d’alarme', async () => {
    const h = host(base, ['gone']);
    await syncSchedule(h);
    for (let day = 1; day <= 5; day += 1) {
      h.clock = at(day, 20);
      await runDueSchedule(h, 'alarm');
      await runDueSchedule(h, 'tab');
      await syncSchedule(h);
    }
    expect(h.fired).toBe(1);
    expect(h.told).toEqual(['gone']);
    expect(h.alarm).toBeUndefined();
    expect(h.saved.problem).toBe('gone');
  });
  it('salon disparu : la sauvegarde continue, dit une seule fois, puis oublié s’il revient', async () => {
    const h = host({ ...base, channels: [{ id: 'a', name: 'a' }, { id: 'b', name: 'b' }] });
    h.missing = ['b'];
    for (const day of [1, 2]) { h.clock = at(day, 20); await runDueSchedule(h, 'alarm'); }
    expect(h.fired).toBe(2);
    expect(h.told).toEqual(['channel-gone']);
    expect(h.saved.missing).toEqual(['b']);
    h.missing = [];
    h.clock = at(3, 20);
    await runDueSchedule(h, 'alarm');
    expect(h.saved.missing).toBeUndefined();
  });
  it('tous les salons choisis ont disparu : arrêt', async () => {
    const h = host(base, ['no-channels']);
    for (const day of [1, 2, 3]) { h.clock = at(day, 20); await runDueSchedule(h, 'alarm'); }
    expect(h.fired).toBe(1);
  });
  it('Discord refuse : pas d’insistance à chaque onglet, nouvel essai le lendemain, puis tout est effacé', async () => {
    const h = host(base, ['refused']);
    h.clock = at(1, 20);
    await runDueSchedule(h, 'alarm');
    await runDueSchedule(h, 'tab');
    await runDueSchedule(h, 'startup');
    expect(h.fired).toBe(1);
    h.clock = at(2, 20);
    await runDueSchedule(h, 'alarm');
    expect(h.fired).toBe(2);
    expect(h.saved.problem).toBeUndefined();
  });
  it('planning arrêté ou changé pendant l’essai : le choix de l’utilisateur gagne', async () => {
    const h = host(base);
    h.clock = at(1, 20);
    h.fire = async () => { await h.storage.remove(); return { outcome: 'queued' }; };
    await runDueSchedule(h, 'alarm');
    expect(h.saved).toBeUndefined();
  });
  it('planning d’une ancienne version : gardé au même rythme, sans départ immédiat', async () => {
    const { startedAt: _none, ...old } = base;
    const h = host({ ...old, frequency: 'weekly', lastFiredAt: at(1, 20) });
    h.clock = at(3, 9);
    await syncSchedule(h);
    await runDueSchedule(h, 'startup');
    expect(h.fired).toBe(0);
    expect(h.alarm).toBe(at(8, 20));
  });
});
