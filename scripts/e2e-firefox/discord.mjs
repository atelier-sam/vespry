import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:https';
import { join } from 'node:path';
import { cdnHosts, discord, discordApi, discordPage, png, token } from '../e2e/fixture.mjs';

// Firefox isole les scripts WebDriver. Le clic fait partir la requête depuis
// le vrai monde MAIN, où l'extension doit observer le fetch du client.
const clientPage = `${discordPage}
<button id="client-activity">Discord fictif</button>
<script>
  document.querySelector('#client-activity').onclick = async () => {
    const response = await fetch('/api/v9/fixture', {
      headers: { authorization: ${JSON.stringify(token)}, 'x-super-properties': 'fixture-properties' },
    });
    document.body.dataset.fixtureOk = String(response.ok);
    document.body.dataset.vespryBridge = String(window.__vespryBridge ?? false);
    document.body.dataset.vespryPosted = String(window.__vespryPosted ?? 0);
  };
</script>`;

export async function localDiscord(dir) {
  const hosts = [new URL(discord).hostname, ...cdnHosts];
  const key = join(dir, 'key.pem');
  const cert = join(dir, 'cert.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1',
    '-nodes', '-days', '1', '-subj', '/CN=discord.com', '-addext',
    `subjectAltName=${hosts.map((host) => 'DNS:' + host).join(',')}`, '-keyout', key, '-out', cert],
  { stdio: 'ignore' });

  let active;
  const server = createServer({ key: await readFile(key), cert: await readFile(cert) }, async (req, res) => {
    const { cdn, handle, beforeMedia, errors, override } = active;
    const host = req.headers.host;
    const url = new URL(req.url, `https://${host}`);
    try {
      assert.ok(hosts.includes(host));
      // Seule la substitution d'un test (le ménage) peut recevoir autre chose qu'une lecture.
      const answer = cdnHosts.includes(host) ? undefined : override?.(url, req.method);
      if (!answer) assert.equal(req.method, 'GET');
      if (answer) {
        assert.equal(req.headers.authorization, token);
        res.writeHead(answer.status ?? 200, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer.json));
      } else if (cdnHosts.includes(host)) {
        assert.equal(req.headers.authorization, undefined);
        cdn.push(url.pathname);
        await beforeMedia?.(url.pathname);
        res.writeHead(200, { 'Content-Type': 'image/png', 'Access-Control-Allow-Origin': '*' }).end(png);
      } else if (url.pathname.startsWith('/channels/')) {
        res.writeHead(200, { 'Content-Type': 'text/html' }).end(clientPage);
      } else if (url.pathname === '/favicon.ico') {
        res.writeHead(204).end();
      } else {
        if (url.pathname === '/api/v9/fixture') assert.equal(req.headers.authorization, token);
        const { status = 200, json } = await handle(url, req.method, req.headers.authorization);
        res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(json));
      }
    } catch (error) {
      errors.push(error);
      res.writeHead(500).end();
    }
  });
  server.listen(443, '127.0.0.1');
  await once(server, 'listening');
  return {
    fixture({ beforeMedia, override, ...options } = {}) {
      const api = [], cdn = [], unexpected = [], errors = [];
      const handle = discordApi({ ...options, api, unexpected });
      active = { api, cdn, unexpected, handle, beforeMedia, override, errors };
      return active;
    },
    async close() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
