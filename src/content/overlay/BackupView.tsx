/**
 * Page « Sauvegarde automatique » : un export incrémental récurrent d'un serveur.
 *
 * Elle remplace la section du même nom, tassée au fond des réglages avancés
 * (retour de Samuel, 21/12/2026 : « la partie backup n'est pas très bien
 * affichée »). Ce n'est pas un réglage de l'export en cours, elle a donc sa
 * place à elle dans l'en-tête.
 *
 * L'heure est stockée en UTC (cf. engine/scheduler.ts) mais se choisit et
 * s'affiche en heure LOCALE : personne ne pense en UTC.
 *
 * UN seul planning actif à la fois : en enregistrer un autre remplace l'ancien.
 */
import type { JSX } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  computeNextFireTime,
  loadSchedule,
  saveSchedule,
  type ScheduleFrequency,
  type ScheduledExport,
} from '../../engine/scheduler';
import type { RawGuild } from '../../engine/types';
import { t } from '../../ui/i18n';
import { formatLocale } from '../../ui/locale-format';
import { formatRelativeFuture, formatRelativePast } from '../../ui/relative-time';

/** Heure proposée au départ, en heure locale : le soir, quand l'ordinateur est allumé. */
const DEFAULT_LOCAL_HOUR = 19;

interface HourChoice {
  hourUtc: number;
  label: string;
  /** Minutes depuis minuit, heure locale : l'ordre de la liste. */
  minutes: number;
}

/** Les 24 heures UTC, dites et triées en heure locale (fuseaux à la demi-heure compris). */
export function localHours(now: Date, locale: string): HourChoice[] {
  const format = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
  return Array.from({ length: 24 }, (_, hourUtc) => {
    const d = new Date(now);
    d.setUTCHours(hourUtc, 0, 0, 0);
    return { hourUtc, label: format.format(d), minutes: d.getHours() * 60 + d.getMinutes() };
  }).sort((a, b) => a.minutes - b.minutes);
}

export function BackupView({ guilds }: { guilds: RawGuild[] }): JSX.Element {
  const hours = useMemo(() => localHours(new Date(), formatLocale()), []);
  const [saved, setSaved] = useState<ScheduledExport | null>(null);
  const [guildId, setGuildId] = useState('');
  const [frequency, setFrequency] = useState<ScheduleFrequency>('daily');
  const [hourUtc, setHourUtc] = useState(
    () => hours.find((h) => h.minutes >= DEFAULT_LOCAL_HOUR * 60)?.hourUtc ?? 18,
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void loadSchedule(chrome.storage.local).then((s) => {
      if (!s) return;
      setSaved(s);
      setGuildId(s.guildId);
      setFrequency(s.frequency);
      setHourUtc(s.hourUtc);
    });
  }, []);

  const guild = guilds.find((g) => g.id === guildId);
  const changed = !saved
    || saved.guildId !== guildId || saved.frequency !== frequency || saved.hourUtc !== hourUtc;

  async function persist(next: ScheduledExport | null): Promise<void> {
    setBusy(true);
    try {
      await saveSchedule(chrome.storage.local, next);
      setSaved(next);
    } finally {
      setBusy(false);
    }
  }

  function save(): void {
    if (!guild) return;
    // Même serveur : on garde la date du dernier passage, sinon l'écran dirait « jamais ».
    const last = saved?.guildId === guild.id ? saved.lastFiredAt : undefined;
    void persist({
      guildId: guild.id, guildName: guild.name, frequency, hourUtc, startedAt: Date.now(),
      ...(last === undefined ? {} : { lastFiredAt: last }),
    });
  }

  return (
    <div class="v-backup">
      <div class="v-backup-in">
        <h2>{t('tab.backup')}</h2>
        <p class="v-backup-intro">{t('backup.intro')}</p>

        {saved && (
          <div class="v-backup-on" role="status">
            <div>
              <strong>{t('backup.on')} · {saved.guildName}</strong>
              <span>
                {t('schedule.next_fire')}{' '}
                {formatRelativeFuture(computeNextFireTime(saved, Date.now()), Date.now())}
              </span>
              <span>
                {saved.lastFiredAt
                  ? `${t('schedule.last_fire')} ${formatRelativePast(saved.lastFiredAt, Date.now())}`
                  : t('schedule.never_fired')}
              </span>
            </div>
            <button type="button" class="v-btn v-btn--ghost" disabled={busy} onClick={() => void persist(null)}>
              {t('backup.stop')}
            </button>
          </div>
        )}

        <div class="v-backup-form">
          <label class="v-backup-row">
            <span>{t('backup.server')}</span>
            <select class="v-input" value={guildId} onChange={(e) => setGuildId((e.target as HTMLSelectElement).value)}>
              <option value="">{t('schedule.choose_server')}</option>
              {guilds.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </label>
          <div class="v-backup-row">
            <span id="v-backup-often">{t('backup.often')}</span>
            <div class="v-seg" role="radiogroup" aria-labelledby="v-backup-often">
              {(['daily', 'weekly'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="radio"
                  aria-checked={frequency === f}
                  class={frequency === f ? 'on' : ''}
                  onClick={() => setFrequency(f)}
                >
                  {t(`schedule.frequency_${f}`)}
                </button>
              ))}
            </div>
          </div>
          <label class="v-backup-row">
            <span>{t('backup.time')}</span>
            <select class="v-input" value={String(hourUtc)} onChange={(e) => setHourUtc(Number((e.target as HTMLSelectElement).value))}>
              {hours.map((h) => <option key={h.hourUtc} value={String(h.hourUtc)}>{h.label}</option>)}
            </select>
          </label>
        </div>

        <button type="button" class="v-btn v-backup-save" disabled={busy || !guild || !changed} onClick={save}>
          {saved ? t('backup.update') : t('backup.enable')}
        </button>
        <p class="v-help">{t('backup.note')}</p>
      </div>
    </div>
  );
}
