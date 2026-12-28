/**
 * Service worker — broker.
 *
 * Le moteur d'export vit dans l'offscreen document. Le service worker :
 * - garantit que l'offscreen existe (le crée à la demande et au démarrage,
 *   pour reprendre les exports interrompus) ;
 * - relaie les commandes des vues (overlay, popup) vers l'offscreen ;
 * - capte les diffusions d'état → badge d'icône + relais aux onglets Discord ;
 * - déclenche les téléchargements et les notifications.
 */
import {
  isCommandEnvelope,
  isDoDownload,
  isGetToken,
  isStateBroadcast,
  progressPct,
  type CommandResponse,
  type ExecEnvelope,
  type VespryCommand,
  type VespryState,
} from '../messaging';
import { getToken } from '../engine/auth';
import { isRestRelayMessage } from '../engine/transport';
import { download } from './download';
import { chromeTabApi, relayRestToTab } from './tab-relay';
import { DISCORD_TAB_READY } from '../content/rest-bridge-protocol';
import { GET_PACE_KIND, PACE_STORAGE_KEY, readPace } from '../engine/pace-setting';
import { installGlobalHandlers, recordEvent } from '../diagnostics';
import { getVersion, SITE_ORIGIN } from '../version';
import { isSchemaReportMessage, maybeSendSchemaReport } from '../engine/schema-report';
import { loadCredits } from '../credits';
import {
  SCHEDULE_STORAGE_KEY,
  SCHEDULED_EXPORT_ALARM_NAME,
  onlyBookkeepingChanged,
} from '../engine/scheduler';
import {
  runDueSchedule, syncSchedule, toResult,
  type ScheduleHost, type ScheduleTrigger,
} from '../engine/schedule-host';
import { scheduleNotice } from '../ui/schedule-text';
import { backupZipName } from '../ui/zip-filename';
import { t } from '../ui/i18n';

installGlobalHandlers('service-worker');

const OFFSCREEN_PATH = 'src/offscreen/offscreen.html';
const DISCORD_URL = 'https://discord.com/channels/@me';

// --- cycle de vie de l'offscreen ---

let creating: Promise<void> | null = null;

async function ensureOffscreen(): Promise<void> {
  if (await chrome.offscreen.hasDocument()) return;
  if (!creating) {
    creating = chrome.offscreen
      .createDocument({
        url: OFFSCREEN_PATH,
        reasons: [chrome.offscreen.Reason.BLOBS],
        justification:
          'Exporte l’historique Discord en arrière-plan (checkpoint IndexedDB, zip).',
      })
      .finally(() => {
        creating = null;
      });
  }
  return creating;
}

// Au démarrage de Chrome : réveille l'offscreen pour reprendre les exports.
chrome.runtime.onStartup.addListener(() => {
  void ensureOffscreen();
  void wakeSchedule('startup');
});

// Installation / mise à jour de l'extension : ré-aligne l'alarme planifiée
// avec le storage. Sans ça, après une mise à jour Chrome efface les alarmes.
chrome.runtime.onInstalled.addListener(() => {
  void wakeSchedule(null);
  setUninstallPage();
});

/**
 * Page ouverte par le navigateur après une désinstallation : une question facultative, rien d'autre n'est
 * envoyé. La version voyage dans le fragment (`#`), que le serveur ne reçoit pas tant qu'on ne répond pas.
 */
function setUninstallPage(): void {
  const path = chrome.i18n.getUILanguage().startsWith('fr') ? '/fr/desinstalle/' : '/uninstalled/';
  void chrome.runtime.setUninstallURL(`${SITE_ORIGIN}${path}#v=${getVersion()}`);
}

// --- planificateur d'export (Phase 3) ---

/** Hôte des sauvegardes planifiées : la logique est commune aux deux navigateurs (`schedule-host.ts`). */
const scheduleHost: ScheduleHost = {
  storage: chrome.storage.local,
  alarms: chrome.alarms,
  fire: async (schedule) => toResult(await forwardCommand({
    cmd: 'scheduled-export-fire', schedule, saveAs: await backupZipName(chrome.storage.local, schedule.guildName),
  })),
  notify: (news, s) => notify(...scheduleNotice(news, s)),
};

/** Repose l'alarme, puis rattrape au besoin une échéance manquée. */
async function wakeSchedule(trigger: ScheduleTrigger | null): Promise<void> {
  try {
    await syncSchedule(scheduleHost);
    if (trigger) await runDueSchedule(scheduleHost, trigger);
  } catch (e) {
    console.warn('[Vespry] sauvegarde planifiée :', e);
    recordEvent('warn', `schedule (${trigger ?? 'sync'}) failed: ${String(e)}`);
  }
}

chrome.storage.onChanged.addListener((changes, areaName) => {
  const change = areaName === 'local' ? changes[SCHEDULE_STORAGE_KEY] : undefined;
  if (!change || onlyBookkeepingChanged(change.oldValue, change.newValue)) return;
  void wakeSchedule(null);
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === SCHEDULED_EXPORT_ALARM_NAME) void wakeSchedule('alarm');
});

/** Onglet Discord prêt : reprises automatiques côté moteur + planifié en attente. */
async function onDiscordTabReady(): Promise<void> {
  await forwardCommand({ cmd: 'discord-tab-ready' });
  await wakeSchedule('tab');
}

// --- relais de commandes ---

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

async function forwardCommand(command: VespryCommand): Promise<CommandResponse> {
  try {
    await ensureOffscreen();
  } catch (e) {
    // L'utilisateur ne pourra plus exporter — c'est critique, on trace pour
    // qu'un rapport remonte la cause exacte (CSP, quota, race au démarrage).
    recordEvent('error', `ensureOffscreen failed: ${String(e)}`);
    return { ok: false, error: `offscreen non créé : ${String(e)}` };
  }
  const envelope: ExecEnvelope = { kind: 'vespry-exec', command };
  // L'offscreen vient peut-être d'être créé : on réessaie le temps que son
  // écouteur de messages soit enregistré.
  let lastError = 'offscreen injoignable';
  for (let i = 0; i < 6; i += 1) {
    try {
      const r = await chrome.runtime.sendMessage(envelope);
      if (r && typeof r === 'object') return r as CommandResponse;
    } catch (e) {
      // silencieux par tentative : la boucle réessaie. On consigne uniquement
      // l'échec FINAL ci-dessous pour éviter 6 lignes redondantes dans le buffer.
      lastError = String(e);
    }
    await sleep(400);
  }
  recordEvent('error', `forwardCommand(${command.cmd}) gave up after 6 attempts: ${lastError}`);
  return { ok: false, error: lastError };
}

// --- ouverture de Discord ---

async function openDiscord(): Promise<void> {
  const tabs = await chrome.tabs.query({ url: 'https://discord.com/*' });
  const existing = tabs[0];
  if (existing?.id !== undefined) {
    await chrome.tabs.update(existing.id, { active: true });
    if (existing.windowId !== undefined) {
      await chrome.windows.update(existing.windowId, { focused: true });
    }
    return;
  }
  await chrome.tabs.create({ url: DISCORD_URL });
}

// --- badge + notifications sur changement d'état ---

const lastStatus = new Map<string, string>();

function updateBadge(state: VespryState): void {
  const running = state.queue.find((q) => q.status === 'in_progress');
  if (running) {
    const pct = progressPct(running);
    // Un run planifié (chrome.alarms) porte une teinte différente —
    // vert ambre vs violet du run manuel — pour que l'utilisateur voie
    // d'un coup d'œil que Vespry s'est réveillé tout seul.
    const color = running.triggeredBy === 'schedule' ? '#d6a85a' : '#5865f2';
    void chrome.action.setBadgeBackgroundColor({ color });
    void chrome.action.setBadgeText({ text: `${pct}%` });
    return;
  }
  const finished = state.queue.some(
    (q) => (q.status === 'completed' || q.status === 'partial') && q.zipReady,
  );
  if (finished) {
    void chrome.action.setBadgeBackgroundColor({ color: '#23a55a' });
    void chrome.action.setBadgeText({ text: '✓' });
    return;
  }
  void chrome.action.setBadgeText({ text: '' });
}

function notify(title: string, message: string): void {
  void chrome.notifications.create({
    type: 'basic',
    iconUrl: chrome.runtime.getURL('src/assets/icon-128.png'),
    title,
    message,
  });
}

function checkTransitions(state: VespryState): void {
  for (const item of state.queue) {
    const prev = lastStatus.get(item.runId);
    if (prev !== item.status) {
      lastStatus.set(item.runId, item.status);
      if (prev === undefined) continue; // première observation, pas de notif
      if (item.status === 'completed' || item.status === 'partial') {
        notify(t('notif.done'), `${item.guildName} · ${t('backup.count', { n: item.messages })}`);
      } else if (item.status === 'paused') {
        notify(t('notif.paused'), `${item.guildName} · ${t('notif.paused_body')}`);
      } else if (item.status === 'failed') {
        notify(t('notif.failed'), `${item.guildName} · ${t('notif.failed_body')}`);
      }
    }
  }
}

async function relayToDiscordTabs(message: unknown): Promise<void> {
  const tabs = await chrome.tabs.query({ url: 'https://discord.com/*' });
  for (const tab of tabs) {
    if (tab.id !== undefined) {
      chrome.tabs.sendMessage(tab.id, message).catch(() => {
        /* onglet sans content script — sans gravité */
      });
    }
  }
}

// --- routeur de messages ---

/**
 * Le port `vespry-keepalive` est utilisé par Firefox pour garder l'event
 * page vivante pendant un export long (cf. `firefox/background.ts`). Côté
 * Chrome il n'a aucun effet (service worker = pas d'event page), mais
 * `RemoteController` l'ouvre dans les deux cas — sans listener côté SW,
 * Chrome déconnecterait immédiatement le port et déclencherait une boucle
 * de reconnexion. On enregistre donc un handler vide qui garde la
 * référence le temps que l'overlay vit.
 */
const KEEPALIVE_NAME = 'vespry-keepalive';
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== KEEPALIVE_NAME) return;
  // Noop : on garde la référence dans le closure le temps que le port
  // vit. Pas besoin de listener message — Chrome diffuse l'état via
  // chrome.runtime.sendMessage broadcast comme avant.
  port.onDisconnect.addListener(() => {
    /* port fermé côté UI — sans gravité */
  });
});

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  // Requête REST du moteur (offscreen) : relayée à un onglet discord.com, d'où
  // elle part réellement. L'offscreen n'a pas `chrome.tabs`.
  if (isRestRelayMessage(message)) {
    void relayRestToTab(chromeTabApi, message.req).then(sendResponse);
    return true;
  }
  if (typeof message === 'object' && message !== null
    && (message as { kind?: unknown }).kind === DISCORD_TAB_READY) {
    // Un onglet Discord vient de s'ouvrir : le moteur reprend ce qui attendait
    // un onglet (export en pause « no-tab », planifié en attente).
    void onDiscordTabReady();
    return false;
  }
  if (typeof message === 'object' && message !== null
    && (message as { kind?: unknown }).kind === GET_PACE_KIND) {
    // L'offscreen n'a pas chrome.storage — on lit le rythme pour lui.
    readPace(chrome.storage.local).then((mode) => sendResponse({ mode })).catch(() => {
      sendResponse({ mode: null });
    });
    return true;
  }
  if (isCommandEnvelope(message)) {
    if (message.command.cmd === 'set-pace') {
      // Persisté ici : l'offscreen n'a pas chrome.storage.
      void chrome.storage.local.set({ [PACE_STORAGE_KEY]: message.command.mode });
    }
    forwardCommand(message.command).then(sendResponse).catch((e: unknown) => {
      sendResponse({ ok: false, error: String(e) });
    });
    return true;
  }
  if (isStateBroadcast(message)) {
    updateBadge(message.state);
    checkTransitions(message.state);
    void relayToDiscordTabs(message);
    return false;
  }
  if (isDoDownload(message)) {
    // Réponse après le lancement (ou la fin, si demandé) : l'offscreen libère l'URL du blob ensuite.
    download(chrome.downloads, message.url, message.filename, message.untilSaved)
      .then(() => sendResponse({ ok: true }))
      .catch((e: unknown) => sendResponse({ ok: false, error: String(e) }));
    return true;
  }
  if (isSchemaReportMessage(message)) {
    // L'offscreen n'a pas chrome.storage : l'opt-in se lit ici. L'URL du
    // service vient des crédits, jamais du message.
    void loadCredits()
      .then((c) => maybeSendSchemaReport(c.donorApiUrl, message.fields))
      .catch(() => { /* crédits illisibles — sans gravité */ });
    return false;
  }
  if (isGetToken(message)) {
    // L'offscreen n'a pas chrome.storage — on lit le jeton pour lui.
    getToken().then((token) => sendResponse({ token })).catch(() => {
      sendResponse({ token: null });
    });
    return true;
  }
  if (typeof message === 'object' && message !== null
    && (message as { kind?: unknown }).kind === 'open-discord') {
    void openDiscord();
    return false;
  }
  return undefined;
});
