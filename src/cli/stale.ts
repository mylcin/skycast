import type { Freshness } from '../core/models.ts';
import type { Messages } from '../i18n/index.ts';
import type { Session } from './session.ts';

/** "5 minutes ago", "3 hours ago" or "2 days ago"; never less than a minute. */
export function ageText(since: number, now: Date, t: Messages): string {
  const minutes = Math.max(1, Math.round((now.getTime() - since) / 60_000));
  if (minutes < 120) return t.cli.minutesAgo(minutes);
  const hours = Math.round(minutes / 60);
  return hours < 48
    ? t.cli.hoursAgo(hours)
    : t.cli.daysAgo(Math.round(hours / 24));
}

/** Warns on stderr that the data is old because the service couldn't be reached. */
export function staleNotice(
  session: Session,
  { fetchedAt, staleBecause }: Freshness
): void {
  const { t } = session;
  const age = ageText(fetchedAt.getTime(), session.now(), t);
  const time = new Intl.DateTimeFormat(t.locale, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(fetchedAt);
  session.notice(
    staleBecause === 'unavailable'
      ? t.cli.staleService(time, age)
      : t.cli.staleData(time, age)
  );
}
