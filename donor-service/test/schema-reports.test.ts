/** Champs inconnus signalés par l'extension : rangés, dédupliqués, relus par la veille quotidienne. */
import { describe, expect, it } from 'vitest';
import worker from '../src/index';
import { freshDb } from './d1-sqlite';

describe('/schema-report → /schema-reports', () => {
  it('additionne les signalements et ne garde que des noms de champs', async () => {
    const env = { DB: freshDb().d1 } as never;
    const send = (fields: string[], version = '1.2.0') => worker.fetch(new Request('https://x.test/schema-report', {
      method: 'POST', body: JSON.stringify({ version, locale: 'fr', fields, contenu: 'secret' }),
    }), env);
    await send(['voice_notes_v2', '<script>']);
    await send(['voice_notes_v2', '<script>']);
    await send(['voice_notes_v2', 'hologram'], '1.1.1');

    const res = await worker.fetch(new Request('https://x.test/schema-reports'), env);
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(JSON.parse(text)).toEqual({ fields: [{ field: 'voice_notes_v2', count: 3 }, { field: 'hologram', count: 1 }] });
    expect(text).not.toMatch(/secret|script/);
  });
});
