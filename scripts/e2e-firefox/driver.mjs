import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { join } from 'node:path';
import { eventually } from '../e2e/fixture.mjs';

export const results = '/results';
const endpoint = 'http://127.0.0.1:4444';

async function request(path, data, method = data === undefined ? 'GET' : 'POST') {
  const response = await fetch(endpoint + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(12_000),
  });
  const { value } = await response.json();
  if (!response.ok) throw new Error(`WebDriver ${method} ${path}: ${value.message}`);
  return value;
}

export async function startDriver() {
  const log = createWriteStream(join(results, 'geckodriver.log'));
  const child = spawn('geckodriver', ['--port', '4444', '--allow-system-access']);
  child.stdout.pipe(log, { end: false });
  child.stderr.pipe(log, { end: false });
  const closed = once(child, 'close').finally(() => log.end());
  // Détecte aussi un échec de spawn pendant que l'on attend /status.
  try {
    await Promise.race([
      closed.then(() => { throw new Error('geckodriver a quitté avant /status'); }),
      eventually(() => request('/status').then((r) => r.ready).catch(() => false), 'geckodriver'),
    ]);
  } catch (error) {
    child.kill();
    await closed.catch(() => {});
    throw error;
  }
  return async () => { child.kill(); await closed; };
}

export async function session(downloads) {
  const { sessionId, capabilities } = await request('/session', {
    capabilities: { alwaysMatch: {
      browserName: 'firefox',
      acceptInsecureCerts: true,
      'moz:firefoxOptions': {
        args: ['-headless'],
        prefs: {
          'intl.accept_languages': 'en-US',
          'network.trr.mode': 5,
          'network.proxy.type': 0,
          'devtools.console.stdout.content': true,
          'browser.download.folderList': 2,
          'browser.download.dir': downloads,
          'browser.download.useDownloadDir': true,
          'browser.helperApps.neverAsk.saveToDisk': 'application/zip,application/octet-stream',
        },
      },
    } },
  });
  const call = (path, data, method) => request(`/session/${sessionId}${path}`, data, method);
  const close = () => call('', undefined, 'DELETE');
  const js = (script, ...args) => call('/execute/sync', { script, args });
  const asyncJs = (script, ...args) => call('/execute/async', { script, args });
  const goto = (url) => call('/url', { url });
  const click = (element) => call(`/element/${element['element-6066-11e4-a52e-4f735466cecf']}/click`, {});
  const find = (selector, label, parent) => js(`
    const [selector, label, parent] = arguments;
    const root = document.querySelector('#vespry-overlay-host')?.shadowRoot ?? document;
    return [...(parent ?? root).querySelectorAll(selector)].find((el) => {
      if (!el.getClientRects().length) return false;
      const ownText = [...el.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent).join('').trim();
      return !label || ownText === label || el.textContent.trim() === label ||
        el.getAttribute('aria-label') === label;
    }) ?? null;
  `, selector, label ?? null, parent ?? null);
  const element = (selector, label, parent) => eventually(
    () => find(selector, label, parent), `${selector} ${label ?? ''}`, 10_000);
  try {
    assert.equal(capabilities.browserName, 'firefox');
    console.log(`Firefox ${capabilities.browserVersion}, geckodriver ${capabilities['moz:geckodriverVersion']}`);
    await call('/window/rect', { width: 1440, height: 1080 });
    await call('/timeouts', { script: 5000, pageLoad: 7500 });
  } catch (error) {
    await close();
    throw error;
  }
  return {
    call, close, js, asyncJs, goto, click, find, element,
    press: async (...loc) => click(await element(...loc)),
    switchTo: (handle) => call('/window', { handle }),
    newTab: async () => {
      const { handle } = await call('/window/new', { type: 'tab' });
      await call('/window', { handle });
      return handle;
    },
    closeTab: () => call('/window', undefined, 'DELETE'),
    async install() {
      const id = await call('/moz/addon/install', { path: join(results, 'vespry.xpi'), temporary: true });
      assert.equal(id, 'vespry@atelier-sam.github.io');
      await call('/moz/context', { context: 'chrome' });
      try {
        return await js('return WebExtensionPolicy.getByID(arguments[0]).getURL("");', id);
      } finally {
        await call('/moz/context', { context: 'content' });
      }
    },
  };
}
