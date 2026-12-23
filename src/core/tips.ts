import { WINDOW_HOURS } from './changes.ts';
import { conditionGroup, isSnow } from './conditions.ts';
import type {
  AirReport,
  DailyForecast,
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

type Hazard =
  /** Air frost: the day's low at or below freezing. */
  | { readonly kind: 'frost'; readonly date: LocalDate; readonly low: number }
  /** Freezing rain, or rain or snow on a day that freezes. */
  | { readonly kind: 'ice'; readonly date: LocalDate }
  /** An extremely hot day: a high of 35 °C or more. */
  | { readonly kind: 'heat'; readonly date: LocalDate; readonly high: number }
  /** Desert dust above the WHO's daily PM10 guideline, in µg/m³. */
  | { readonly kind: 'dust'; readonly dust: number };

export type Advisory = Hazard & {
  /**
   * The day before had it too, and this day is no worse. Where frost or
   * heat is the season's normal, it would otherwise be said every day until
   * nobody reads it.
   */
  readonly repeated: boolean;
};

interface Limits {
  /** An hour is wet from this amount on, if it is also 50% likely. */
  readonly wet: number;
  readonly jacket: number;
  readonly freezing: number;
  readonly heat: number;
  /**
   * A low or high this much further than the day before is worse: the same
   * step as "warmer tomorrow" (changes.ts), so ordinary ups and downs
   * within a cold spell or a hot summer don't count.
   */
  readonly worse: number;
}

/** In the report's own units. */
const LIMITS: Record<UnitSystem, Limits> = {
  metric: { wet: 0.2, jacket: 10, freezing: 0, heat: 35, worse: 5 },
  imperial: { wet: 0.01, jacket: 50, freezing: 32, heat: 95, worse: 9 },
};

const LIKELY = 50;
/** UV 6 and up is "high": the WHO advises sun protection. */
const SUNSCREEN_UV = 6;
/** WHO 2021 air-quality guideline for PM10, 24-hour mean, in µg/m³. */
const DUST = 45;
/** Dust this far above yesterday's peak is worse, in µg/m³. */
const DUST_WORSE = 45;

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

/** How bad a day is in each category, higher is worse; absent when it isn't. */
interface Severity {
  readonly frost?: number;
  readonly ice?: number;
  readonly heat?: number;
}

/** In whole degrees, as people read them. */
function severityOf(day: DailyForecast, limits: Limits): Severity {
  const freezing = day.temperatureMin <= limits.freezing;
  const freezingRain = conditionGroup(day.weatherCode) === 'freezing-rain';
  const wetDay = day.precipitationSum !== null && day.precipitationSum > 0;
  return {
    ...(freezing && { frost: -Math.round(day.temperatureMin) }),
    ...((freezingRain || (freezing && wetDay)) && {
      ice: freezingRain ? 2 : 1,
    }),
    ...(day.temperatureMax >= limits.heat && {
      heat: Math.round(day.temperatureMax),
    }),
  };
}

/**
 * Advisories for today and tomorrow, by date, then dust from the air
 * quality. Each day is compared with the one before it: today with
 * yesterday, when the report has it. Never official: renderers say so next
 * to each one, and leave out the repeated ones.
 */
export function advisoriesFor(
  report: WeatherReport,
  air?: AirReport | null
): Advisory[] {
  const limits = LIMITS[report.units];
  const advisories: Advisory[] = [];
  let before: Severity = report.yesterday
    ? severityOf(report.yesterday, limits)
    : {};
  const repeated = (
    kind: keyof Severity,
    severity: number,
    worse: number
  ): boolean => {
    const last = before[kind];
    return last !== undefined && severity - last < worse;
  };
  for (const day of report.daily.slice(0, 2)) {
    const { date } = day;
    const severity = severityOf(day, limits);
    const { frost, ice, heat } = severity;
    if (frost !== undefined)
      advisories.push({
        kind: 'frost',
        date,
        low: day.temperatureMin,
        repeated: repeated('frost', frost, limits.worse),
      });
    if (ice !== undefined)
      advisories.push({
        kind: 'ice',
        date,
        repeated: repeated('ice', ice, 1),
      });
    if (heat !== undefined)
      advisories.push({
        kind: 'heat',
        date,
        high: day.temperatureMax,
        repeated: repeated('heat', heat, limits.worse),
      });
    before = severity;
  }
  const dust = air?.current?.dust;
  if (dust !== null && dust !== undefined && dust >= DUST) {
    const peak = air?.dustYesterday ?? 0;
    advisories.push({
      kind: 'dust',
      dust,
      repeated: peak >= DUST && dust - peak < DUST_WORSE,
    });
  }
  return advisories;
}
