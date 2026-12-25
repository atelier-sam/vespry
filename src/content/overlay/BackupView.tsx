/**
 * Page « Sauvegarde automatique » : ce que Vespry refait tout seul, et ce qui cloche.
 *
 * On ne choisit rien de neuf ici : la sauvegarde EST un export, choisi dans « Exporter » puis répété (Samuel,
 * 23/12/2026 : « on sélectionne les serveurs au moment de la sauvegarde »). Avant, cette page avait son propre choix
 * de serveur et prenait tous les salons, sans le dire. Seuls le rythme et l'heure se changent sur place.
 *
 * L'heure est stockée en UTC (cf. engine/scheduler.ts) mais se choisit en heure LOCALE.
 * UN seul planning actif à la fois : en enregistrer un autre remplace l'ancien.
 */
import type { JSX } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import {
  SCHEDULE_STORAGE_KEY, computeNextFireTime, isDue, isStopped, loadSchedule, saveSchedule,
  type ScheduleFrequency, type ScheduledExport,
} from '../../engine/scheduler';
import type { ExportRunSummary } from '../../messaging';
import { t } from '../../ui/i18n';
import { formatLocale } from '../../ui/locale-format';
import { formatRelativeFuture, formatRelativePast } from '../../ui/relative-time';
import { missingText, problemText } from '../../ui/schedule-text';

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

export const defaultHourUtc = (): number =>
  localHours(new Date(), formatLocale()).find((h) => h.minutes >= DEFAULT_LOCAL_HOUR * 60)?.hourUtc ?? 18;

/** Le planning enregistré, tenu à jour quand l'arrière-plan ou un autre onglet le change. */
export function useSchedule(): ScheduledExport | null {
  const [schedule, setSchedule] = useState<ScheduledExport | null>(null);
  useEffect(() => {
    const read = (): void => { void loadSchedule(chrome.storage.local).then(setSchedule); };
    const onChange = (changes: Record<string, unknown>, area: string): void => {
      if (area === 'local' && SCHEDULE_STORAGE_KEY in changes) read();
    };
    read();
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, []);
  return schedule;
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}): JSX.Element {
  return (
    <div class="v-seg" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} class={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function HourSelect({ value, onChange }: { value: number; onChange: (hourUtc: number) => void }): JSX.Element {
  const hours = useMemo(() => localHours(new Date(), formatLocale()), []);
  return (
    <select
      class="v-input"
      aria-label={t('backup.time')}
      value={String(value)}
      onChange={(e) => onChange(Number((e.target as HTMLSelectElement).value))}
    >
      {hours.map((h) => <option key={h.hourUtc} value={String(h.hourUtc)}>{h.label}</option>)}
    </select>
  );
}

export function BackupView({ onPick, onEdit, listRuns }: {
  /** Va choisir des salons dans « Exporter ». */
  onPick: () => void;
  /** Rouvre « Exporter » avec le choix actuel. */
  onEdit: (s: ScheduledExport) => void;
  listRuns: () => Promise<ExportRunSummary[]>;
}): JSX.Element {
  const saved = useSchedule();
  const [lastCount, setLastCount] = useState<number | null>(null);
  const guildId = saved?.guildId;
  const lastFiredAt = saved?.lastFiredAt;
  useEffect(() => {
    void listRuns().then((runs) => {
      const last = runs.find((r) => r.origin === 'schedule' && r.guildId === guildId
        && (r.status === 'completed' || r.status === 'partial'));
      setLastCount(last?.messageCount ?? null);
    });
  }, [guildId, lastFiredAt, listRuns]);

  const save = (next: ScheduledExport | null): void => { void saveSchedule(chrome.storage.local, next); };
  /** Nouveau rythme ou nouvelle heure : le calendrier repart de maintenant. */
  const retime = (patch: Partial<ScheduledExport>): void => {
    if (saved) save({ ...saved, ...patch, startedAt: Date.now() });
  };

  if (!saved) {
    return (
      <div class="v-backup">
        <div class="v-backup-in">
          <h2>{t('tab.backup')}</h2>
          <p class="v-backup-intro">{t('backup.intro')}</p>
          <p class="v-backup-how">{t('backup.empty')}</p>
          <button type="button" class="v-btn v-backup-save" onClick={onPick}>{t('backup.pick')}</button>
        </div>
      </div>
    );
  }

  const now = Date.now();
  const stopped = isStopped(saved);
  const missing = saved.missing ?? [];
  const last = saved.lastFiredAt
    ? `${t('schedule.last_fire')} ${formatRelativePast(saved.lastFiredAt, now)}${lastCount === null ? '' : ` · ${t('backup.count', { n: lastCount })}`}`
    : t('schedule.never_fired');
  const waiting = isDue(saved, now);
  const next = waiting
    ? t('backup.waiting')
    : `${t('schedule.next_fire')} ${formatRelativeFuture(computeNextFireTime(saved, now), now)}`;
  const title = stopped ? t('backup.stopped') : saved.problem ? t('backup.failed') : t(waiting ? 'backup.waiting_title' : 'backup.on');
  const tone = stopped ? 'is-stop' : saved.problem || waiting || missing.length > 0 ? 'is-warn' : '';
  const options = saved.options;
  const media = (['images', 'videos', 'audio', 'files'] as const).filter((m) => !options || options.media[m]);
  const content = [
    (options?.formats ?? ['html']).map((f) => t(`format.${f}`)).join(', '),
    [...media, ...(options?.media.server ? ['server'] : [])].map((m) => t(`media.${m}`)).join(', '),
    options?.zones.length ? `${t('group.filters')} : ${t('group.active', { n: options.zones.length })}` : '',
  ].filter(Boolean).join(' · ');

  /** Oublie les salons disparus. S'il n'en reste aucun, le planning s'est déjà arrêté. */
  const forgetMissing = (): void => {
    const { missing: gone = [], channels = [], ...rest } = saved;
    save({ ...rest, channels: channels.filter((c) => !gone.includes(c.id)) });
  };

  return (
    <div class="v-backup">
      <div class="v-backup-in">
        <h2>{t('tab.backup')}</h2>
        <p class="v-backup-intro">{t('backup.intro')}</p>

        <div class={`v-backup-on ${tone}`} role="status">
          <div>
            <strong>{title} · {saved.guildName}</strong>
            {saved.problem && <span>{problemText(saved.problem)}</span>}
            {!stopped && missing.length > 0 && <span>{missingText(saved)}</span>}
            {!stopped && <span>{next}</span>}
            <span>{last}</span>
            {stopped && <span>{t('backup.kept')}</span>}
          </div>
          <div class="v-backup-acts">
            {!stopped && missing.length > 0 && (
              <button type="button" class="v-btn v-btn--ghost" onClick={forgetMissing}>{t('backup.remove')}</button>
            )}
            <button type="button" class="v-btn v-btn--ghost" onClick={() => save(null)}>
              {t(stopped ? 'backup.dismiss' : 'backup.stop')}
            </button>
          </div>
        </div>

        {!stopped && (
          <>
            <div class="v-backup-form">
              <div class="v-backup-row v-backup-row--act">
                <span>{t('backup.channels')}</span>
                <div class="v-backup-chs">
                  {saved.channels
                    ? saved.channels.map((c) => <i key={c.id} class={missing.includes(c.id) ? 'gone' : ''}># {c.name}</i>)
                    : t('backup.all_channels')}
                </div>
                <button type="button" class="v-btn v-btn--ghost" onClick={() => onEdit(saved)}>{t('backup.edit')}</button>
              </div>
              <div class="v-backup-row">
                <span>{t('backup.content')}</span>
                <div>{content}</div>
              </div>
              <div class="v-backup-row">
                <span>{t('backup.often')}</span>
                <Segmented<ScheduleFrequency>
                  label={t('backup.often')}
                  value={saved.frequency}
                  options={[['daily', t('repeat.daily')], ['weekly', t('repeat.weekly')]]}
                  onChange={(frequency) => retime({ frequency })}
                />
              </div>
              <div class="v-backup-row">
                <span>{t('backup.time')}</span>
                <HourSelect value={saved.hourUtc} onChange={(hourUtc) => retime({ hourUtc })} />
              </div>
            </div>
            <p class="v-help">{t('backup.note')}</p>
          </>
        )}
      </div>
    </div>
  );
}
