import type { Freshness } from '../core/models.ts';
import type { Session } from './session.ts';

/** Warns on stderr that the data is old because the service couldn't be reached. */
export function staleNotice(
  session: Session,
  { fetchedAt, staleBecause }: Freshness
): void {
  const { t } = session;
  const minutes = Math.max(
    1,
    Math.round((session.now().getTime() - fetchedAt.getTime()) / 60_000)
  );
  const age =
    minutes < 120
      ? t.cli.minutesAgo(minutes)
      : t.cli.hoursAgo(Math.round(minutes / 60));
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
