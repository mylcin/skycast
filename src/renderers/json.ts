import { nextChanges } from '../core/changes.ts';
import { conditionGroup } from '../core/conditions.ts';
import type {
  AirReport,
  Attribution,
  DailyForecast,
  Freshness,
  Location,
  WeatherReport,
} from '../core/models.ts';
import { moonIllumination, moonPhase } from '../core/moon.ts';
import { UNIT_LABELS } from '../core/units.ts';
import type { Messages } from '../i18n/index.ts';
import { airJson } from './air.ts';
import { describeChange } from './changes.ts';
import { notesJson } from './notes.ts';
import { conditionText } from './common.ts';
import { getSymbols } from './symbols.ts';

/**
 * The `--json` contract. Bump the version on breaking changes; adding fields
 * is not breaking. Numbers are in the units named in `units`.
 */
export const JSON_SCHEMA_VERSION = 1;

export type Json = null | boolean | number | string | Json[] | JsonObject;

/** `undefined` fields are left out of the output. */
export interface JsonObject {
  [key: string]: Json | undefined;
}

export function locationJson(location: Location): Json {
  return {
    name: location.name,
    region: location.region,
    country: location.country,
    countryCode: location.countryCode,
    latitude: location.latitude,
    longitude: location.longitude,
    timezone: location.timezone,
  };
}

const condition = (code: number | null, t: Messages) => ({
  weatherCode: code,
  condition: conditionGroup(code),
  description: conditionText(code, t),
});

function dayJson(day: DailyForecast, t: Messages): JsonObject {
  return {
    date: day.date,
    ...condition(day.weatherCode, t),
    temperatureMin: day.temperatureMin,
    temperatureMax: day.temperatureMax,
    precipitationSum: day.precipitationSum,
    precipitationProbability: day.precipitationProbability,
    snowfallSum: day.snowfallSum,
    windSpeedMax: day.windSpeedMax,
    windGustsMax: day.windGustsMax,
    windDirection: day.windDirection,
    uvIndexMax: day.uvIndexMax,
    sunrise: day.sunrise,
    sunset: day.sunset,
    // Tells polar night (0) from midnight sun (86400) when there is no sunrise.
    daylightSeconds: day.daylightSeconds,
    moon: day.moon && {
      phase: day.moon.phase,
      name: moonPhase(day.moon.phase),
      description: t.moonPhases[moonPhase(day.moon.phase)],
      illumination: Math.round(moonIllumination(day.moon.phase) * 100) / 100,
      rise: day.moon.rise,
      set: day.moon.set,
    },
  };
}

export function metaJson(freshness: Freshness): JsonObject {
  return {
    fetchedAt: freshness.fetchedAt.toISOString(),
    cached: freshness.cached,
    stale: freshness.stale,
    // "offline" or "unavailable"; left out for fresh data.
    staleBecause: freshness.staleBecause,
  };
}

export function attributionJson(attribution: readonly Attribution[]): Json[] {
  return attribution.map(a => ({
    text: a.text,
    url: a.url,
    license: a.license,
  }));
}

export function reportJson(
  report: WeatherReport,
  t: Messages
): { [key: string]: Json | undefined } {
  const { current } = report;
  return {
    location: locationJson(report.location),
    units: { system: report.units, ...UNIT_LABELS[report.units] },
    current: current && {
      time: current.time,
      temperature: current.temperature,
      feelsLike: current.feelsLike,
      humidity: current.humidity,
      windSpeed: current.windSpeed,
      windGusts: current.windGusts,
      windDirection: current.windDirection,
      ...condition(current.weatherCode, t),
      isDay: current.isDay,
      uvIndex: current.uvIndex,
      precipitation: current.precipitation,
      pressure: current.pressure,
      cloudCover: current.cloudCover,
      dewPoint: current.dewPoint,
    },
    daily: report.daily.map(day => dayJson(day, t)),
    // Only `now` asks for it.
    yesterday: report.yesterday && dayJson(report.yesterday, t),
    hourly: report.hourly.map(hour => ({
      time: hour.time,
      temperature: hour.temperature,
      feelsLike: hour.feelsLike,
      precipitationProbability: hour.precipitationProbability,
      precipitation: hour.precipitation,
      ...condition(hour.weatherCode, t),
      isDay: hour.isDay,
      windSpeed: hour.windSpeed,
      windGusts: hour.windGusts,
    })),
    meta: metaJson(report.freshness),
    attribution: attributionJson(report.attribution),
  };
}

/**
 * What changes next (see core/changes.ts), each with its sentence in the
 * UI language, for status bars and notifications.
 */
export function changesJson(report: WeatherReport, t: Messages): Json[] {
  const symbols = getSymbols(true);
  return nextChanges(report, report.units).map(change => ({
    ...change,
    description: describeChange(change, report, t, symbols),
  }));
}

/**
 * `now` as JSON: the report as it always was, today without hours, plus
 * the `changes` that the extra hours and day were fetched for.
 */
export function nowJson(
  report: WeatherReport,
  t: Messages,
  air?: AirReport | null
): { [key: string]: Json | undefined } {
  return {
    ...reportJson(
      { ...report, daily: report.daily.slice(0, 1), hourly: [] },
      t
    ),
    changes: changesJson(report, t),
    // Each advisory says `official: false`: they are derived, not issued.
    ...notesJson(report, t, getSymbols(true), air),
    // Null when the air-quality request failed; the forecast still shows.
    air: air === undefined ? undefined : air && airReportJson(air, t),
  };
}

/** `air --json`, and the `air` field of `now --json`. */
export function airReportJson(report: AirReport, t: Messages): JsonObject {
  return {
    ...airJson(report, t),
    meta: metaJson(report.freshness),
    attribution: attributionJson(report.attribution),
  };
}

/** Pretty JSON with a trailing newline. `undefined` fields are left out. */
export function renderJson(value: JsonObject): string {
  return `${JSON.stringify({ schemaVersion: JSON_SCHEMA_VERSION, ...value }, null, 2)}\n`;
}
