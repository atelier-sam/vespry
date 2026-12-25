import { describe, expect, it } from 'vitest';
import { isAllowedRequest, userIdFromToken } from './transport';

const R = '/channels/111/messages/222/reactions/';

describe('isAllowedRequest — liste blanche des routes', () => {
  // Essai réel du 06/11/2026 : le client Discord n'appelle jamais ces routes.
  it('routes de fils : seule la recherche du client passe', () => {
    expect(isAllowedRequest({ method: 'GET', path: '/guilds/123/threads/active' })).toBe(false);
    expect(isAllowedRequest({ method: 'GET', path: '/channels/123/threads/archived/public' })).toBe(false);
    expect(isAllowedRequest({ method: 'GET', path: '/channels/123/threads/archived/private' })).toBe(false);
    expect(isAllowedRequest({
      method: 'GET',
      path: '/channels/123/threads/search?archived=true&sort_by=last_message_time&sort_order=desc&limit=25&offset=0',
    })).toBe(true);
  });

  it('emojis et stickers du serveur : en lecture seulement', () => {
    for (const path of ['/guilds/1/emojis', '/guilds/1/stickers']) {
      expect(isAllowedRequest({ method: 'GET', path })).toBe(true);
      expect(isAllowedRequest({ method: 'DELETE', path, asUser: '1' })).toBe(false);
    }
    expect(isAllowedRequest({ method: 'GET', path: '/guilds/1/members' })).toBe(false);
  });

  it('accepte les routes de lecture et la suppression d’un message', () => {
    expect(isAllowedRequest({ method: 'GET', path: '/users/@me' })).toBe(true);
    expect(isAllowedRequest({ method: 'GET', path: '/channels/1/messages?limit=100&before=9' })).toBe(true);
    expect(isAllowedRequest({ method: 'DELETE', path: '/channels/1/messages/2', asUser: '42' })).toBe(true);
  });

  it('accepte les emoji tels que getReactions les encode (unicode et custom)', () => {
    for (const key of ['👍', 'party_blob:123456789012345678', '❤️', 'a-b_c']) {
      const path = `${R}${encodeURIComponent(key)}?limit=100&type=0`;
      expect(isAllowedRequest({ method: 'GET', path })).toBe(true);
    }
  });

  // Relecture Codex H2 (06/11/2026) : le segment emoji ouvrait une remontée
  // de chemin, normalisée ensuite par l'analyseur d'URL.
  it('refuse une remontée de chemin cachée dans le segment emoji', () => {
    const attaques = [
      `${R}%2e%2e\\%2e%2e\\%2e%2e\\%2e%2e\\%2e%2e\\%2e%2e\\users\\@me\\billing\\payment-sources`,
      `${R}%2E%2E`,
      `${R}..`,
      `${R}x%2fy`,
      `${R}x%5Cy`,
      `${R}x\\y`,
      `${R}x#frag`,
      `${R}x.y`,
    ];
    for (const path of attaques) {
      expect(isAllowedRequest({ method: 'GET', path }), path).toBe(false);
    }
  });

  it('refuse méthode, chemin hors liste, URL absolue', () => {
    expect(isAllowedRequest({ method: 'POST', path: '/users/@me' })).toBe(false);
    expect(isAllowedRequest({ method: 'GET', path: '/users/@me/billing/payment-sources' })).toBe(false);
    expect(isAllowedRequest({ method: 'GET', path: 'https://evil.example/' })).toBe(false);
    expect(isAllowedRequest({ method: 'GET', path: '//evil.example/channels/1' })).toBe(false);
    expect(isAllowedRequest({ method: 'DELETE', path: '/channels/1/messages', asUser: '42' })).toBe(false);
  });
});

describe('isAllowedRequest — écritures (ménage)', () => {
  const edit = { method: 'PATCH', path: '/channels/1/messages/2', asUser: '42' };

  it('PATCH : exactement { content }, 1 à 2000 caractères', () => {
    expect(isAllowedRequest({ ...edit, body: { content: 'x' } })).toBe(true);
    expect(isAllowedRequest({ ...edit, body: { content: 'x'.repeat(2000) } })).toBe(true);
    for (const body of [
      undefined, null, 'x', [], ['x'], {}, { content: '' }, { content: '  \n' }, { content: 5 },
      { content: 'x'.repeat(2001) }, { content: 'x', flags: 4 }, { content: 'x', attachments: [] }, { flags: 4 },
    ]) {
      expect(isAllowedRequest({ ...edit, body }), JSON.stringify(body)).toBe(false);
    }
  });

  it('PATCH : un message, aucune autre route', () => {
    const body = { content: 'x' };
    for (const path of ['/channels/1', '/users/@me', '/guilds/1', '/channels/1/messages', '/channels/1/messages/2/reactions/a/@me']) {
      expect(isAllowedRequest({ ...edit, path, body }), path).toBe(false);
    }
  });

  it('aucun paramètre sur une écriture', () => {
    expect(isAllowedRequest({ ...edit, path: `${edit.path}?a=1`, body: { content: 'x' } })).toBe(false);
    expect(isAllowedRequest({ method: 'DELETE', path: '/channels/1/messages/2?a=1', asUser: '42' })).toBe(false);
  });

  it('un corps est refusé avec GET et DELETE', () => {
    const body = { content: 'x' };
    expect(isAllowedRequest({ method: 'GET', path: '/users/@me', body })).toBe(false);
    expect(isAllowedRequest({ method: 'DELETE', path: '/channels/1/messages/2', asUser: '42', body })).toBe(false);
  });

  it('aucune écriture sans compte attendu', () => {
    expect(isAllowedRequest({ method: 'DELETE', path: '/channels/1/messages/2' })).toBe(false);
    expect(isAllowedRequest({ method: 'PATCH', path: '/channels/1/messages/2', body: { content: 'x' } })).toBe(false);
    expect(isAllowedRequest({ method: 'DELETE', path: `${R}a/@me` })).toBe(false);
  });

  it('réaction : la sienne (@me), jamais celle d\'un autre ni toutes', () => {
    const del = (path: string): boolean => isAllowedRequest({ method: 'DELETE', path, asUser: '42' });
    for (const key of ['👍', 'party_blob:123456789012345678', '❤️']) expect(del(`${R}${encodeURIComponent(key)}/@me`), key).toBe(true);
    for (const tail of ['a/42', 'a', '', 'a/@me/x', '%2e%2e/@me', '../@me', 'a%2fb/@me']) expect(del(`${R}${tail}`), tail).toBe(false);
    expect(isAllowedRequest({ method: 'GET', path: `${R}a/@me` })).toBe(false);
  });
});

describe('userIdFromToken', () => {
  it('lit l\'id du premier segment (base64 sans remplissage, base64url)', () => {
    const id = '123456789012345678';
    const head = btoa(id).replace(/=+$/, '');
    expect(userIdFromToken(`${head}.Gx.y`)).toBe(id);
    expect(userIdFromToken(`${head.replace(/\+/g, '-').replace(/\//g, '_')}.Gx.y`)).toBe(id);
  });
  it('null si absent ou de forme inconnue', () => {
    expect(userIdFromToken(undefined)).toBeNull();
    expect(userIdFromToken('pas.un.jeton!')).toBeNull();
    expect(userIdFromToken(`${btoa('abc')}.x.y`)).toBeNull();
  });
  it('asUser doit être un id', () => {
    expect(isAllowedRequest({ method: 'GET', path: '/users/@me', asUser: '42' })).toBe(true);
    expect(isAllowedRequest({ method: 'GET', path: '/users/@me', asUser: 'x' })).toBe(false);
    expect(isAllowedRequest({ method: 'GET', path: '/users/@me', asUser: 42 })).toBe(false);
  });
});
