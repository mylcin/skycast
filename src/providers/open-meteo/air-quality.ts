import * as z from 'zod';
import type {
  AirDay,
  AirNow,
  AirQuality,
  PollenKind,
} from '../../core/models.ts';
import type { HttpClient } from '../../infra/http.ts';
import type { AirQualityProvider } from '../types.ts';
import { parser } from './schemas.ts';

export const AIR_QUALITY_URL =
  'https://air-quality-api.open-meteo.com/v1/air-quality';

/** CAMS forecasts run twice a day; an hour keeps "now" close enough. */
const CACHE = { ttlMs: 60 * 60_000, staleMs: 24 * 3_600_000 };

const series = z.array(z.number().nullable());
const value = z.number().nullable();

const current = z.object({
  time: z.string(),
  european_aqi: value,
  us_aqi: value,
  pm2_5: value,
  pm10: value,
  ozone: value,
  nitrogen_dioxide: value,
  dust: value,
});

/** Pollen is only forecast for Europe; elsewhere the series are null. */
const hourly = z.object({
  time: z.array(z.string()),
  european_aqi: series,
  us_aqi: series,
  alder_pollen: series,
  birch_pollen: series,
  grass_pollen: series,
  mugwort_pollen: series,
  olive_pollen: series,
  ragweed_pollen: series,
  /** For yesterday's peak only, so an answer without it still counts. */
  dust: series.optional(),
});

const airResponse = z.object({
  timezone: z.string(),
  utc_offset_seconds: z.number(),
  current: current.optional(),
  hourly: hourly.optional(),
});

export type AirPoint = z.infer<typeof airResponse>;

const parse = parser(airResponse);

const CURRENT_VARIABLES = Object.keys(current.shape).filter(k => k !== 'time');
const HOURLY_VARIABLES = Object.keys(hourly.shape).filter(k => k !== 'time');

const POLLEN: Readonly<Record<PollenKind, keyof z.infer<typeof hourly>>> = {
  alder: 'alder_pollen',
  birch: 'birch_pollen',
  grass: 'grass_pollen',
  mugwort: 'mugwort_pollen',
  olive: 'olive_pollen',
  ragweed: 'ragweed_pollen',
};

const known = (values: readonly (number | null)[]): number[] =>
  values.filter((v): v is number => v !== null);

/** The highest value and its hour, the first of equals; nulls when none. */
function worst(
  times: readonly string[],
  values: readonly (number | null)[]
): { value: number | null; time: string | null } {
  let value: number | null = null;
  let time: string | null = null;
  values.forEach((candidate, i) => {
    if (candidate !== null && (value === null || candidate > value)) {
      value = candidate;
      time = times[i] ?? null;
    }
  });
  return { value, time };
}

/** One decimal: classes start at whole grains. */
const mean = (values: readonly (number | null)[]): number | null => {
  const numbers = known(values);
  if (numbers.length === 0) return null;
  const sum = numbers.reduce((a, b) => a + b, 0);
  return Math.round((sum / numbers.length) * 10) / 10;
};

/**
 * Open-Meteo answers with zeros, not nulls, while CAMS data for an hour is
 * missing. An index of exactly 0 would need every pollutant at exactly
 * zero, which real air never is, so it counts as no reading: otherwise a
 * gap in the data would show as the cleanest air there is.
 */
const index = (value: number | null): number | null =>
  value === 0 ? null : value;

/** Hourly values grouped into local days, in order. */
export function toAirQuality(point: AirPoint): AirQuality {
  const reading = point.current;
  // With the European index missing, its zero concentrations are too.
  const blank = reading?.european_aqi === 0;
  const amount = (value: number | null): number | null =>
    blank && value === 0 ? null : value;
  const now: AirNow | null = reading
    ? {
        time: reading.time,
        europeanAqi: index(reading.european_aqi),
        usAqi: index(reading.us_aqi),
        pm25: amount(reading.pm2_5),
        pm10: amount(reading.pm10),
        ozone: amount(reading.ozone),
        nitrogenDioxide: amount(reading.nitrogen_dioxide),
        dust: amount(reading.dust),
      }
    : null;

  const daily: AirDay[] = [];
  const hours = point.hourly;
  // Today's peak is the worst hour still to come: "Extremely poor" at
  // 21:00 for a 03:00 peak would warn about what is over.
  const thisHour = reading?.time.slice(0, 13);
  if (hours) {
    const dates = [...new Set(hours.time.map(time => time.slice(0, 10)))];
    for (const date of dates) {
      const indexes = hours.time.flatMap((time, i) =>
        time.startsWith(date) ? [i] : []
      );
      const pick = (values: readonly (number | null)[]) =>
        indexes.map(i => values[i] ?? null);
      const ahead = indexes.filter(
        i =>
          thisHour === undefined ||
          (hours.time[i] ?? '').slice(0, 13) >= thisHour
      );
      const peak = (values: readonly (number | null)[]) =>
        worst(
          ahead.map(i => hours.time[i] ?? ''),
          ahead.map(i => index(values[i] ?? null))
        );
      const european = peak(hours.european_aqi);
      const us = peak(hours.us_aqi);
      daily.push({
        date,
        europeanAqiMax: european.value,
        usAqiMax: us.value,
        europeanAqiMaxTime: european.time,
        usAqiMaxTime: us.time,
        pollen: Object.fromEntries(
          Object.entries(POLLEN).map(([kind, key]) => [
            kind,
            mean(pick(hours[key] as (number | null)[])),
          ])
        ) as Record<PollenKind, number | null>,
      });
    }
  }
  return {
    timezone: point.timezone,
    utcOffsetSeconds: point.utc_offset_seconds,
    current: now,
    daily,
  };
}

/** "YYYY-MM-DD" at the place, today or `days` later. */
const localDate = (now: Date, offsetSeconds: number, days = 0): string =>
  new Date(now.getTime() + offsetSeconds * 1000 + days * 86_400_000)
    .toISOString()
    .slice(0, 10);

/** The dustiest hour of a day; null when the answer has none for it. */
function dustOn(point: AirPoint, date: string): number | null {
  const values = point.hourly?.time.flatMap((time, i) =>
    time.startsWith(date) ? [point.hourly?.dust?.[i] ?? null] : []
  );
  const readings = known(values ?? []);
  return readings.length > 0 ? Math.max(...readings) : null;
}

export interface OpenMeteoAirOptions {
  readonly http: HttpClient;
  readonly url?: string;
  /** Decides which days are past. Injected in tests. */
  readonly now?: () => Date;
}

export function createOpenMeteoAirQuality({
  http,
  url = AIR_QUALITY_URL,
  now = () => new Date(),
}: OpenMeteoAirOptions): AirQualityProvider {
  return {
    id: 'open-meteo-air-quality',
    attribution: {
      text: 'Air quality by CAMS (Copernicus) via Open-Meteo.com',
      url: 'https://open-meteo.com/en/docs/air-quality-api',
      license: 'CC BY 4.0',
      // Open-Meteo asks for a reference to itself next to CAMS.
      names: ['CAMS (Copernicus)', 'Open-Meteo.com'],
    },
    async airQuality(point, signal) {
      const ask = (domains?: 'cams_global') => {
        const query = new URL(url);
        const params = query.searchParams;
        params.set('latitude', String(Number(point.latitude.toFixed(4))));
        params.set('longitude', String(Number(point.longitude.toFixed(4))));
        params.set('current', CURRENT_VARIABLES.join(','));
        params.set('hourly', HOURLY_VARIABLES.join(','));
        // Today, tomorrow and a spare day for an answer cached before midnight.
        params.set('forecast_days', '3');
        // And yesterday, to tell new dust from dust that was there already.
        params.set('past_days', '1');
        params.set('timezone', 'auto');
        if (domains) params.set('domains', domains);
        return http.getJson(query, {
          parse,
          cache: CACHE,
          ...(signal && { signal }),
        });
      };
      let { data, freshness } = await ask();
      // The European data can fall a day behind: on 14 December 2026 it
      // ended at midnight and every hour after read 0, everywhere. The
      // global data, coarser and without pollen, had those hours, so it is
      // asked when Europe has no index for now. Failing that, the European
      // answer stands and says there is no reading.
      if (index(data.current?.european_aqi ?? null) === null) {
        try {
          ({ data, freshness } = await ask('cams_global'));
        } catch (error) {
          if (signal?.aborted) throw error;
        }
      }
      const air = toAirQuality(data);
      const today = localDate(now(), air.utcOffsetSeconds);
      const yesterday = localDate(now(), air.utcOffsetSeconds, -1);
      return {
        air: {
          ...air,
          dustYesterday: dustOn(data, yesterday),
          daily: air.daily.filter(day => day.date >= today).slice(0, 2),
        },
        freshness,
      };
    },
  };
}
