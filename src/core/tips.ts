import { WINDOW_HOURS } from './changes.ts';
import { conditionGroup, isSnow } from './conditions.ts';
import type {
  AirReport,
  HourlyForecast,
  LocalDate,
  LocalDateTime,
  UnitSystem,
  WeatherReport,
} from './models.ts';

/**
 * Practical notes derived only from the forecast in hand: one tip (what to
 * take or wear), and unofficial advisories in the categories national
 * weather services warn about. Thresholds and sources: docs/thresholds.md.
 */

export type Tip =
  /** The first likely wet hour in the next 12, and whether it is this one. */
  | {
      readonly kind: 'umbrella';
      readonly from: LocalDateTime;
      readonly thisHour: boolean;
    }
  | { readonly kind: 'sunscreen'; readonly uvIndex: number }
  | { readonly kind: 'jacket'; readonly feelsLike: number };

export type Advisory =
  /** Air frost: the day's low at or below freezing. */
  | { readonly kind: 'frost'; readonly date: LocalDate; readonly low: number }
  /** Freezing rain, or rain or snow on a day that freezes. */
  | { readonly kind: 'ice'; readonly date: LocalDate }
  /** An extremely hot day: a high of 35 °C or more. */
  | { readonly kind: 'heat'; readonly date: LocalDate; readonly high: number }
  /** Desert dust above the WHO's daily PM10 guideline, in µg/m³. */
  | { readonly kind: 'dust'; readonly dust: number };

interface Limits {
  /** An hour is wet from this amount on, if it is also 50% likely. */
  readonly wet: number;
  readonly jacket: number;
  readonly freezing: number;
  readonly heat: number;
}

/** In the report's own units. */
const LIMITS: Record<UnitSystem, Limits> = {
  metric: { wet: 0.2, jacket: 10, freezing: 0, heat: 35 },
  imperial: { wet: 0.01, jacket: 50, freezing: 32, heat: 95 },
};

const LIKELY = 50;
/** UV 6 and up is "high": the WHO advises sun protection. */
const SUNSCREEN_UV = 6;
/** WHO 2021 air-quality guideline for PM10, 24-hour mean, in µg/m³. */
const DUST = 45;

const wet = (hour: HourlyForecast, limits: Limits): boolean =>
  (hour.precipitationProbability ?? 0) >= LIKELY &&
  (hour.precipitation ?? 0) >= limits.wet &&
  !isSnow(hour.weatherCode);

/** The most useful tip, or null: umbrella, then sunscreen, then a jacket. */
export function tipFor(report: WeatherReport): Tip | null {
  const { current } = report;
  if (!current) return null;
  const limits = LIMITS[report.units];
  const hours = report.hourly.slice(0, WINDOW_HOURS);
  const firstWet = hours.find(hour => wet(hour, limits));
  if (firstWet) {
    const thisHour = firstWet.time.slice(0, 13) <= current.time.slice(0, 13);
    return { kind: 'umbrella', from: firstWet.time, thisHour };
  }
  const today = report.daily.find(
    day => day.date === current.time.slice(0, 10)
  );
  if (
    current.isDay &&
    today?.uvIndexMax !== null &&
    today?.uvIndexMax !== undefined &&
    Math.round(today.uvIndexMax) >= SUNSCREEN_UV
  ) {
    return { kind: 'sunscreen', uvIndex: Math.round(today.uvIndexMax) };
  }
  if (current.feelsLike <= limits.jacket) {
    return { kind: 'jacket', feelsLike: current.feelsLike };
  }
  return null;
}

/**
 * Advisories for today and tomorrow, by date, then dust from the air
 * quality. Never official: renderers say so next to each one.
 */
export function advisoriesFor(
  report: WeatherReport,
  air?: AirReport | null
): Advisory[] {
  const limits = LIMITS[report.units];
  const advisories: Advisory[] = [];
  for (const day of report.daily.slice(0, 2)) {
    const freezing = day.temperatureMin <= limits.freezing;
    if (freezing) {
      advisories.push({
        kind: 'frost',
        date: day.date,
        low: day.temperatureMin,
      });
    }
    const precipitation =
      day.precipitationSum !== null && day.precipitationSum > 0;
    if (
      conditionGroup(day.weatherCode) === 'freezing-rain' ||
      (freezing && precipitation)
    ) {
      advisories.push({ kind: 'ice', date: day.date });
    }
    if (day.temperatureMax >= limits.heat) {
      advisories.push({
        kind: 'heat',
        date: day.date,
        high: day.temperatureMax,
      });
    }
  }
  const dust = air?.current?.dust;
  if (dust !== null && dust !== undefined && dust >= DUST) {
    advisories.push({ kind: 'dust', dust });
  }
  return advisories;
}
