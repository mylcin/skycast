import { WINDOW_HOURS } from '../../core/changes.ts';
import { CancelledError, UsageError } from '../../core/errors.ts';
import type { Location, WeatherReport } from '../../core/models.ts';
import { simulate, type Simulation } from '../../core/simulate.ts';
import type { ForecastRequest } from '../../providers/types.ts';
import { renderCompare } from '../../renderers/compare.ts';
import {
  canShowSky,
  currentView,
  renderCurrentCompact,
  SKY_PICTURE,
} from '../../renderers/current.ts';
import { renderForecast } from '../../renderers/forecast.ts';
import { renderHourly } from '../../renderers/hourly.ts';
import {
  type JsonObject,
  nowJson,
  renderJson,
  reportJson,
} from '../../renderers/json.ts';
import {
  renderStatusLine,
  type StatusFormat,
} from '../../renderers/status-line.ts';
import { renderWaybar } from '../../renderers/waybar.ts';
import { describeError, type Failure } from '../errors.ts';
import {
  locate,
  resolvePlace,
  type Fallback,
  type PlaceInput,
} from '../locate.ts';
import type { Session } from '../session.ts';
import type { Animation } from '../settings.ts';
import { staleNotice } from '../stale.ts';
import { airOrNull } from './air.ts';

export const MAX_COMPARE = 10;

/** Fetches reports with a spinner and warns about offline (stale) data. */
export async function fetchReports(
  session: Session,
  locations: readonly Location[],
  request: ForecastRequest
): Promise<WeatherReport[]> {
  session.spinner.start();
  try {
    const reports = await session.services.weather.reports(locations, request, {
      units: session.units,
      ...(session.signal && { signal: session.signal }),
    });
    const stale = reports.find(report => report.freshness.stale);
    if (stale) staleNotice(session, stale.freshness);
    return reports;
  } finally {
    session.spinner.stop();
  }
}

/**
 * What `now` asks for: the current hour, the next ones, yesterday and
 * tomorrow, for what changes next. Status lines and MCP ask for the same,
 * so they share the cache.
 */
export const NOW_REQUEST: ForecastRequest = {
  current: true,
  days: 2,
  hours: WINDOW_HOURS + 1,
  yesterday: true,
};

export async function now(
  session: Session,
  input: PlaceInput &
    Simulation & {
      format?: StatusFormat | undefined;
      waybar?: true | undefined;
      /**
       * How to animate the picture after printing it; set only where it
       * can play (see run.ts).
       */
      animate?: Animation | undefined;
      /** Whether this weather is new to the user (seen.ts), for `on`. */
      isNew?: ((report: WeatherReport) => Promise<boolean>) | undefined;
      /** False to leave the picture out (--no-picture or the setting). */
      picture?: boolean | undefined;
    },
  fallback?: Fallback
): Promise<void> {
  if (input.waybar && session.json)
    throw new UsageError(session.t.cli.waybarWithJson);
  if (input.format && session.json)
    throw new UsageError(session.t.cli.formatWithJson);
  const location = await locate(session, input, fallback);
  // Air quality goes in the full view, JSON and the Waybar tooltip, asked
  // for alongside the forecast; a bare status line and --compact skip it.
  const withAir = input.waybar === true || (!input.format && !session.compact);
  const [[fetched], air] = await Promise.all([
    fetchReports(session, [location], NOW_REQUEST),
    withAir ? airOrNull(session, location) : undefined,
  ]);
  if (!fetched) return;
  const report = simulate(fetched, input);
  if (input.waybar) {
    session.out(
      renderWaybar(report, session.render, session.now(), input.format, air)
    );
  } else if (input.format) {
    const line = renderStatusLine(
      input.format,
      report,
      session.render,
      session.now()
    );
    session.out(`${line}\n`);
  } else if (session.json)
    session.out(renderJson(nowJson(report, session.t, air)));
  else if (session.compact)
    session.out(renderCurrentCompact(report, session.render));
  else {
    // The sky loads as its own chunk: status bars never pay for it.
    const picture = input.picture !== false;
    const painter =
      picture && canShowSky(session.render)
        ? await import('../../renderers/sky.ts')
        : undefined;
    const sky =
      painter?.skyFor(report, SKY_PICTURE.width, SKY_PICTURE.height) ?? null;
    const view = currentView(report, session.render, {
      air,
      sky:
        painter && sky
          ? painter.skyText(sky.draw(), session.render.paint.level)
          : null,
      picture,
    });
    session.out(view.text);
    if (input.animate && view.picture) {
      // Asked whatever the setting, so weather seen once with --no-animate
      // doesn't play the next time. Simulated weather is there to try the
      // animations: always new, and never remembered as seen.
      const fresh =
        report !== fetched || ((await input.isNew?.(report)) ?? true);
      if (input.animate === 'always' || (input.animate === 'on' && fresh)) {
        const { playPicture, playSky } = await import('../animate.ts');
        if (view.picture.kind === 'sky' && sky)
          await playSky(session, view, sky);
        else await playPicture(session, view);
      }
    }
  }
}

export async function forecast(
  session: Session,
  input: PlaceInput & { days: number },
  fallback?: Fallback
): Promise<void> {
  const location = await locate(session, input, fallback);
  const [report] = await fetchReports(session, [location], {
    current: true,
    days: input.days,
    hours: 0,
  });
  if (!report) return;
  if (session.json) session.out(renderJson(reportJson(report, session.t)));
  else
    session.out(
      renderForecast(report, session.render, { compact: session.compact })
    );
}

export async function hourly(
  session: Session,
  input: PlaceInput & { hours: number },
  fallback?: Fallback
): Promise<void> {
  const location = await locate(session, input, fallback);
  const [report] = await fetchReports(session, [location], {
    current: true,
    days: 1,
    hours: input.hours,
  });
  if (!report) return;
  if (session.json) session.out(renderJson(reportJson(report, session.t)));
  else
    session.out(
      renderHourly(report, session.render, { compact: session.compact })
    );
}

interface CompareOutcome {
  readonly query: string;
  readonly location?: Location;
  readonly error?: unknown;
  readonly failure?: Failure;
}

export interface Comparison {
  /** One per query, in order: a report or why there is none. */
  readonly outcomes: readonly (CompareOutcome & {
    readonly report?: WeatherReport;
  })[];
  /** The reports that came back, in query order. */
  readonly reports: readonly WeatherReport[];
  /** The worst exit code among the places that failed; 0 when none did. */
  readonly exitCode: number;
}

/**
 * Resolves each place on its own, so one unknown name doesn't sink the
 * rest, then fetches the ones found in one request.
 */
export async function comparePlaces(
  session: Session,
  queries: readonly string[]
): Promise<Comparison> {
  const { t } = session;
  const places = queries.map(query => query.trim()).filter(Boolean);
  if (places.length < 2) throw new UsageError(t.cli.compareNeedsTwo);
  if (places.length > MAX_COMPARE)
    throw new UsageError(t.cli.compareTooMany(MAX_COMPARE));

  const outcomes: CompareOutcome[] = await Promise.all(
    places.map(async query => {
      try {
        return {
          query,
          location: await resolvePlace(session, query, { countryFlag: false }),
        };
      } catch (error) {
        if (error instanceof CancelledError) throw error;
        return { query, error, failure: describeError(error, t) };
      }
    })
  );
  const found = outcomes.filter(
    (outcome): outcome is CompareOutcome & { location: Location } =>
      outcome.location !== undefined
  );
  const failed = outcomes.filter(outcome => outcome.failure);
  if (found.length === 0) {
    // Nothing to show: fail like a single-place command would.
    throw failed[0]?.error;
  }

  const reports = await fetchReports(
    session,
    found.map(outcome => outcome.location),
    { current: true, days: 1, hours: 0 }
  );
  const byQuery = new Map(
    found.map((outcome, i) => [outcome.query, reports[i]])
  );
  return {
    outcomes: outcomes.map(outcome => {
      const report = byQuery.get(outcome.query);
      return report ? { ...outcome, report } : outcome;
    }),
    reports,
    exitCode: Math.max(
      0,
      ...failed.map(outcome => outcome.failure?.exitCode ?? 0)
    ),
  };
}

/** `compare --json`: every query with its report or its error. */
export function compareJson(
  { outcomes }: Comparison,
  session: Session
): JsonObject {
  return {
    results: outcomes.map(outcome =>
      outcome.report
        ? {
            query: outcome.query,
            ok: true,
            report: reportJson(outcome.report, session.t),
          }
        : {
            query: outcome.query,
            ok: false,
            error: {
              code: outcome.failure?.code ?? 'INTERNAL',
              message: outcome.failure?.message ?? '',
            },
          }
    ),
  };
}

/**
 * Resolves every place in parallel (prompts still come one at a time),
 * fetches them in one request, and reports places that failed without
 * hiding the ones that worked.
 * @returns the exit code: 0, or the most severe failure's.
 */
export async function compare(
  session: Session,
  queries: readonly string[]
): Promise<number> {
  const comparison = await comparePlaces(session, queries);
  if (session.json) session.out(renderJson(compareJson(comparison, session)));
  else {
    for (const outcome of comparison.outcomes) {
      if (outcome.failure)
        session.notice(
          session.t.cli.compareFailed(outcome.query, outcome.failure.message)
        );
    }
    session.out(
      renderCompare(comparison.reports, session.render, {
        compact: session.compact,
      })
    );
  }
  return comparison.exitCode;
}
