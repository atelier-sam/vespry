import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLIENT_MARKS, clientChanges, compareSpec, issueFor, knownIds, missingMarks, reportChanges, snapshot } from './compare.mjs';
import { watchMessageSchema, getDetectedUnknowns, resetSchemaWatch } from '../../src/engine/schema-watch';

const known = JSON.parse(readFileSync(new URL('known.json', import.meta.url), 'utf8'));
const copy = () => structuredClone(known);

describe('veille Discord', () => {
  it("ne signale rien quand rien n'a changé", () => {
    expect(compareSpec(known, copy())).toEqual([]);
  });

  it('signale un nouveau type de message comme une nouveauté', () => {
    const next = copy();
    next.enums.MessageType['99'] = 'HOLOGRAM';
    expect(compareSpec(known, next)).toMatchObject([{ id: 'enum:MessageType:99:added', level: 'new' }]);
  });

  it('signale comme rupture un champ retiré, un type changé, une route retirée ou dépréciée', () => {
    const next = copy();
    delete next.fields.MessageResponse.content;
    next.fields.MessageResponse.attachments = 'object';
    delete next.routes['get /channels/{channel_id}/messages'];
    next.routes['get /users/@me'] = 'deprecated';
    const changes = compareSpec(known, next);
    expect(changes).toHaveLength(4);
    expect(changes.every((c) => c.level === 'break')).toBe(true);
  });

  it('lit énumérations, champs et routes dans la description officielle', () => {
    const spec = {
      components: { schemas: {
        MessageType: { type: 'integer', oneOf: [{ title: 'DEFAULT', const: 0 }] },
        MessageResponse: { properties: { type: { $ref: '#/components/schemas/MessageType' }, poll: { oneOf: [{ type: 'null' }, { type: 'object' }] }, content: { type: ['null', 'string'] } } },
      } },
      paths: { '/users/@me': { get: {} } },
    };
    expect(snapshot(spec)).toEqual({
      enums: { MessageType: { 0: 'DEFAULT' } },
      fields: { MessageResponse: { content: 'string', poll: 'object', type: 'integer' } },
      routes: { 'get /users/@me': 'ok' },
    });
  });

  it('retrouve les marques du client malgré les noms minifiés, et dit celle qui manque', () => {
    const client = 'webpackChunkdiscord_app;x={get:C,post:$a,put:R,patch:y,del:L};t.oldFormErrors&&a;e.set("X-Super-Properties",o);"Authorization"in e;'
      + 'M:e=>`/channels/${e}/messages`,U:"/users/@me/channels",T:e=>`/channels/${e}/threads/search`';
    expect(missingMarks([client])).toEqual([]);
    const missing = missingMarks([client.replace('del:L', 'remove:L')]);
    expect(clientChanges(missing)).toMatchObject([{ id: 'client:rest-module', level: 'break' }]);
    expect(missingMarks([])).toHaveLength(CLIENT_MARKS.length);
  });

  it('écarte des signalements les champs connus et tout ce qui n’est pas un nom de champ', () => {
    const changes = reportChanges([{ field: 'content' }, { field: 'voice_notes_v2' }, { field: '@someone <b>' }], known);
    expect(changes.map((c) => c.id)).toEqual(['report:voice_notes_v2']);
  });

  it('un ticket porte les identifiants qui empêchent de le rouvrir', () => {
    const next = copy();
    next.enums.MessageType['99'] = 'HOLOGRAM';
    delete next.routes['get /channels/{channel_id}/messages'];
    const changes = compareSpec(known, next);
    const { title, body } = issueFor(changes, { build: '1' });
    expect(title).toMatch(/^Discord change may break Vespry: .*\(\+1\)$/);
    expect([...knownIds([body, null])].sort()).toEqual(changes.map((c) => c.id).sort());
  });

  it('un champ de message accepté dans known.json est aussi connu de l’extension', () => {
    resetSchemaWatch();
    watchMessageSchema(known.fields.MessageResponse);
    expect(getDetectedUnknowns()).toEqual([]);
  });
});
