import type { AirReport, Location } from '../../core/models.ts';
import { renderAir, renderAirCompact } from '../../renderers/air.ts';
import {
  airReportJson,
  type JsonObject,
  locationJson,
  renderJson,
} from '../../renderers/json.ts';
import { locate, type PlaceInput } from '../locate.ts';
import type { Session } from '../session.ts';
import { staleNotice } from '../stale.ts';

/** Air quality for a place; throws like a forecast does. */
export async function fetchAir(
  session: Session,
  location: Location
): Promise<AirReport> {
  const report = await session.services.air.report(location, session.signal);
  if (report.freshness.stale) staleNotice(session, report.freshness);
  return report;
}

/**
 * Air quality next to the forecast in `now`: a failure is logged with
 * --verbose and the line is left out, so the weather always shows.
 */
export async function airOrNull(
  session: Session,
  location: Location
): Promise<AirReport | null> {
  try {
    return await session.services.air.report(location, session.signal);
  } catch (error) {
    session.log(
      `air quality left out: ${error instanceof Error ? error.message : String(error)}`
    );
    return null;
  }
}

/** `air --json`: the place, then the readings. */
export function airPayload(report: AirReport, session: Session): JsonObject {
  return {
    location: locationJson(report.location),
    ...airReportJson(report, session.t),
  };
}

export async function air(
  session: Session,
  input: PlaceInput,
  fallback?: () => Location | undefined
): Promise<void> {
  const location = await locate(session, input, fallback);
  session.spinner.start();
  let report: AirReport;
  try {
    report = await fetchAir(session, location);
  } finally {
    session.spinner.stop();
  }
  const now = session.now();
  if (session.json) session.out(renderJson(airPayload(report, session)));
  else if (session.compact)
    session.out(renderAirCompact(report, session.units, session.render, now));
  else session.out(renderAir(report, session.units, session.render, now));
}
