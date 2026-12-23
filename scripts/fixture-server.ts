/**
 * A local stand-in for the Open-Meteo APIs, answering from the saved
 * fixtures. Used by the end-to-end tests and to record the demo GIF, so
 * neither depends on the network or on today's weather.
 *
 *   node scripts/fixture-server.ts            # prints the base URL, runs until stopped
 *   FIXTURE_DAYLIGHT=1 node scripts/fixture-server.ts   # day or night by the sun, for the demo
 *   FIXTURE_CONDITION=rain node scripts/fixture-server.ts   # raining now, for the demo
 *   SKYCAST_FORECAST_URL=<base>/v1/forecast SKYCAST_GEOCODING_URL=<base>/v1/search \
 *   SKYCAST_AIR_QUALITY_URL=<base>/v1/air-quality skycast now Istanbul
 */
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';
import {
  isSimulatedCondition,
  SIMULATED,
  type SimulatedCondition,
} from '../src/core/simulate.ts';
import { sunPosition, type SunTimes, sunTimesOn } from '../src/core/sun.ts';

const fixtures = new URL('../tests/fixtures/open-meteo/', import.meta.url);
const load = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`${name}.json`, fixtures), 'utf8'));

/** Query (lower case) and language → geocoding fixture. */
const PLACES: Record<string, string> = {
  'istanbul:en': 'geo-istanbul-en',
  'istanbul:tr': 'geo-istanbul-tr',
  'i̇stanbul:tr': 'geo-istanbul-tr',
  'paris:en': 'geo-paris-en',
  'paris:tr': 'geo-paris-tr',
  'paris, france:en': 'geo-paris-france-en',
  'paris, france:tr': 'geo-paris-france-en',
  'new york:en': 'geo-new-york-en',
  'new york:tr': 'geo-new-york-en',
  'london:en': 'geo-london-en',
  'tokyo:en': 'geo-tokyo-en',
  'tokyo:tr': 'geo-tokyo-en',
  'berlin:en': 'geo-berlin-en',
  'ankara:en': 'geo-ankara-tr',
  'ankara:tr': 'geo-ankara-tr',
  'yakutsk:en': 'geo-yakutsk-en',
  'yakutsk:tr': 'geo-yakutsk-en',
  'marble bar:en': 'geo-marble-bar-en',
  'marble bar:tr': 'geo-marble-bar-en',
};

/**
 * Other climates, for what depends on them: hard frost every day, and
 * every day over 35 °C. Anywhere else is Istanbul.
 */
const CLIMATES = ['forecast-yakutsk-winter', 'forecast-marble-bar-summer'];

type Json = Record<string, unknown>;

const HOUR = 3_600_000;

/** "2026-09-27T00:30" or "2026-09-27", moved by whole milliseconds. */
function shift(value: unknown, ms: number): unknown {
  if (typeof value !== 'string') return value;
  const date = value.length === 10 ? `${value}T00:00` : value;
  const moved = new Date(Date.parse(`${date}Z`) + ms).toISOString();
  return value.length === 10 ? moved.slice(0, 10) : moved.slice(0, 16);
}

/**
 * Moves a saved forecast so it looks fetched now: hours by whole hours,
 * days by whole days. Without this the CLI would drop the saved hours and
 * days as past once the fixture is older than a day. Moved days get their
 * own sunrise, sunset and daylight: September's are wrong in December.
 */
export function asIfFetchedAt(point: Json, now: Date): Json {
  const current = point.current as Json | undefined;
  const offset = Number(point.utc_offset_seconds ?? 0) * 1000;
  if (typeof current?.time !== 'string') return point;
  const reference = Date.parse(`${current.time}Z`) - offset;
  if (Number.isNaN(reference)) return point;
  const hours = Math.floor((now.getTime() - reference) / HOUR) * HOUR;
  const localDay = (ms: number): number =>
    Math.floor((ms + offset) / 86_400_000);
  const days = (localDay(reference + hours) - localDay(reference)) * 86_400_000;

  const series = (block: unknown, keys: string[], ms: number): unknown => {
    if (!block || typeof block !== 'object') return block;
    const copy: Json = { ...(block as Json) };
    for (const key of keys) {
      const list = copy[key];
      if (Array.isArray(list)) copy[key] = list.map(item => shift(item, ms));
    }
    return copy;
  };
  const place = {
    latitude: Number(point.latitude),
    longitude: Number(point.longitude),
  };
  const utcOffset = Number(point.utc_offset_seconds ?? 0);
  const local = (ms: number): string =>
    new Date(ms + offset).toISOString().slice(0, 16);
  /**
   * Each day's own sunrise and sunset, local "2026-12-14T08:22", and the
   * daylight between them in seconds; the saved values, moved, on a day
   * the sun neither rises nor sets.
   */
  const ownSun = (daily: Json): Json => {
    const dates = daily.time;
    if (!Array.isArray(dates)) return daily;
    const suns = dates.map((date: unknown) =>
      typeof date === 'string' ? sunTimesOn(date, place, utcOffset) : null
    );
    const copy: Json = { ...daily };
    const each = (
      key: string,
      value: (sun: SunTimes) => string | number | null
    ): void => {
      const list = copy[key];
      if (!Array.isArray(list)) return;
      copy[key] = list.map((saved: unknown, i) => {
        const sun = suns[i];
        return (sun && value(sun)) ?? saved;
      });
    };
    each('sunrise', ({ sunrise }) =>
      sunrise === null ? null : local(sunrise)
    );
    each('sunset', ({ sunset }) => (sunset === null ? null : local(sunset)));
    each('daylight_duration', ({ sunrise, sunset }) =>
      sunrise === null || sunset === null ? null : (sunset - sunrise) / 1000
    );
    return copy;
  };
  const daily = series(point.daily, ['time', 'sunrise', 'sunset'], days);
  return {
    ...point,
    current: { ...current, time: shift(current.time, hours) },
    hourly: series(point.hourly, ['time'], hours),
    daily:
      days === 0 || !daily || typeof daily !== 'object'
        ? daily
        : ownSun(daily as Json),
  };
}

/**
 * Day or night by where the sun is at the forecast's current time, rather
 * than as saved: the fixture was saved at night, and a demo recorded at
 * noon would otherwise show a night sky beside "12:30". Tests leave it
 * off, so their output doesn't depend on the hour they run at.
 */
export function withDaylight(point: Json): Json {
  const current = point.current as Json | undefined;
  const offset = Number(point.utc_offset_seconds ?? 0) * 1000;
  if (typeof current?.time !== 'string') return point;
  const at = Date.parse(`${current.time}Z`) - offset;
  const { elevation } = sunPosition(at, {
    latitude: Number(point.latitude),
    longitude: Number(point.longitude),
  });
  return {
    ...point,
    current: { ...current, is_day: elevation > -0.83 ? 1 : 0 },
  };
}

/**
 * The current condition replaced, as `--simulate` does in the CLI, so the
 * demo shows rain with the command a reader would type. Only the current
 * code changes; the hours and days stay as saved.
 */
export function withCondition(
  point: Json,
  condition: SimulatedCondition
): Json {
  const current = point.current as Json | undefined;
  if (!current) return point;
  return {
    ...point,
    current: { ...current, weather_code: SIMULATED[condition] },
  };
}

/**
 * The same for the air-quality answer: the current hour by whole hours,
 * the hourly series by whole days, so each day still runs 00:00 to 23:00.
 */
export function airAsIfFetchedAt(point: Json, now: Date): Json {
  const current = point.current as Json | undefined;
  const offset = Number(point.utc_offset_seconds ?? 0) * 1000;
  if (typeof current?.time !== 'string') return point;
  const reference = Date.parse(`${current.time}Z`) - offset;
  if (Number.isNaN(reference)) return point;
  const hours = Math.floor((now.getTime() - reference) / HOUR) * HOUR;
  const localDay = (ms: number): number =>
    Math.floor((ms + offset) / 86_400_000);
  const days = (localDay(reference + hours) - localDay(reference)) * 86_400_000;
  const hourly = point.hourly as Json | undefined;
  return {
    ...point,
    current: { ...current, time: shift(current.time, hours) },
    ...(hourly && {
      hourly: {
        ...hourly,
        time: Array.isArray(hourly.time)
          ? hourly.time.map(time => shift(time, days))
          : hourly.time,
      },
    }),
  };
}

/** Places whose forecast never arrives, to test Ctrl+C and timeouts. */
export const HANGING_LATITUDE = '-89.9';

/**
 * Places whose forecast arrives late, as on a busy CI runner: long enough
 * after the request for the spinner to come up (200 ms) and draw a few
 * frames before the report.
 */
export const SLOW_LATITUDE = '-89.8';
export const SLOW_MS = 600;

export interface FixtureServer {
  readonly url: string;
  readonly forecastUrl: string;
  readonly geocodingUrl: string;
  readonly airQualityUrl: string;
  close(): Promise<void>;
}

export async function startFixtureServer(
  port = 0,
  now: () => Date = () => new Date(),
  {
    daylight = false,
    condition,
  }: {
    readonly daylight?: boolean;
    /** Istanbul's current condition, wherever Istanbul is served. */
    readonly condition?: SimulatedCondition | undefined;
  } = {}
): Promise<FixtureServer> {
  const istanbul = load('forecast-istanbul') as Json;
  const climates = CLIMATES.map(name => load(name) as Json);
  /** The saved forecast nearest to a request's one place. */
  const forecastAt = (latitude: number, longitude: number): Json =>
    climates.find(
      point =>
        Math.abs(Number(point.latitude) - latitude) < 0.5 &&
        Math.abs(Number(point.longitude) - longitude) < 0.5
    ) ?? istanbul;
  const isIstanbul = (point: Json): boolean =>
    point.latitude === istanbul.latitude &&
    point.longitude === istanbul.longitude;
  const fetched = (point: Json, at: Date): Json => {
    const moved = asIfFetchedAt(point, at);
    const lit = daylight ? withDaylight(moved) : moved;
    return condition && isIstanbul(lit) ? withCondition(lit, condition) : lit;
  };
  const server: Server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const send = (status: number, body: unknown): void => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body));
    };
    if (url.pathname === '/v1/search') {
      const key = `${url.searchParams.get('name')?.toLowerCase()}:${url.searchParams.get('language')}`;
      const name = PLACES[key];
      send(200, name ? load(name) : load('geo-not-found'));
      return;
    }
    if (url.pathname === '/v1/forecast') {
      const latitudes = url.searchParams.get('latitude')?.split(',') ?? [];
      if (latitudes.includes(HANGING_LATITUDE)) return; // never answer
      if (latitudes.includes(SLOW_LATITUDE)) {
        setTimeout(() => {
          if (!response.destroyed) send(200, fetched(istanbul, now()));
        }, SLOW_MS);
        return;
      }
      const at = now();
      if (latitudes.length <= 1) {
        const longitude = Number(url.searchParams.get('longitude'));
        const saved = forecastAt(Number(latitudes[0]), longitude);
        send(200, fetched(saved, at));
        return;
      }
      const many = load('forecast-compare') as Json[];
      send(
        200,
        latitudes.map((_, i) => fetched(many[i % many.length] ?? {}, at))
      );
      return;
    }
    if (url.pathname === '/v1/air-quality') {
      send(200, airAsIfFetchedAt(load('air-istanbul') as Json, now()));
      return;
    }
    send(404, { error: true, reason: 'Not Found' });
  });
  await new Promise<void>(resolve => server.listen(port, '127.0.0.1', resolve));
  const { port: actual } = server.address() as AddressInfo;
  const url = `http://127.0.0.1:${actual}`;
  return {
    url,
    forecastUrl: `${url}/v1/forecast`,
    geocodingUrl: `${url}/v1/search`,
    airQualityUrl: `${url}/v1/air-quality`,
    close: () =>
      new Promise(resolve => {
        server.closeAllConnections();
        server.close(() => {
          resolve();
        });
      }),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const condition = process.env.FIXTURE_CONDITION;
  if (condition !== undefined && !isSimulatedCondition(condition)) {
    throw new Error(
      `FIXTURE_CONDITION must be one of ${Object.keys(SIMULATED).join(', ')}`
    );
  }
  const server = await startFixtureServer(
    Number(process.env.PORT ?? 0),
    undefined,
    { daylight: process.env.FIXTURE_DAYLIGHT === '1', condition }
  );
  process.stdout.write(`${server.url}\n`);
}
