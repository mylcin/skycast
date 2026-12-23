import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  asIfFetchedAt,
  SLOW_LATITUDE,
  SLOW_MS,
  startFixtureServer,
  withCondition,
  withDaylight,
} from '../../../scripts/fixture-server.ts';

describe('asIfFetchedAt', () => {
  const saved = JSON.parse(
    readFileSync(
      new URL(
        '../../fixtures/open-meteo/forecast-istanbul.json',
        import.meta.url
      ),
      'utf8'
    )
  ) as Record<string, unknown>;
  type Daily = Record<'time' | 'sunrise' | 'sunset', string[]> & {
    daylight_duration: number[];
  };
  const daily = (point: Record<string, unknown>, at: string): Daily =>
    asIfFetchedAt(point, new Date(at)).daily as Daily;

  it('serves the saved days as they are on the day they were saved', () => {
    expect(daily(saved, '2026-09-27T15:30:00Z')).toEqual(saved.daily);
  });

  it('gives days it moves their own sunrise and sunset', () => {
    // Istanbul, on UTC+3 all year: 08:22 and 17:37 on 14 December.
    const december = daily(saved, '2026-12-14T09:30:00Z');
    expect(december.time.slice(0, 2)).toEqual(['2026-12-14', '2026-12-15']);
    expect(december.sunrise[0]).toBe('2026-12-14T08:22');
    expect(december.sunset[0]).toBe('2026-12-14T17:37');
    expect(december.sunrise).toHaveLength(december.time.length);
    expect(december.sunset).toHaveLength(december.time.length);
    // And the daylight between them: 9 h 15 min, not September's 11 h 57.
    expect(Math.round((december.daylight_duration[0] ?? 0) / 60)).toBe(555);
    // Midsummer: 05:33 and 20:40.
    const june = daily(saved, '2027-06-21T09:30:00Z');
    expect(june.sunrise[0]).toBe('2027-06-21T05:33');
    expect(june.sunset[0]).toBe('2027-06-21T20:40');
  });

  it('keeps the saved time, moved, where the sun neither rises nor sets', () => {
    // Svalbard in December: polar night.
    const arctic = { ...saved, latitude: 78.2, longitude: 15.6 };
    const december = daily(arctic, '2026-12-14T09:30:00Z');
    expect(december.sunrise[0]).toBe('2026-12-14T06:56');
    expect(december.sunset[0]).toBe('2026-12-14T18:53');
    expect(december.daylight_duration[0]).toBe(43_021.32);
  });
});

describe('withDaylight', () => {
  const istanbul = (time: string) => ({
    latitude: 41.01,
    longitude: 28.95,
    utc_offset_seconds: 10_800,
    current: { time, is_day: 0, temperature_2m: 19 },
  });
  const isDay = (time: string): unknown =>
    (withDaylight(istanbul(time)).current as Record<string, unknown>).is_day;

  it('sets day or night by the sun at the current time', () => {
    // Sunrise 08:22 and sunset 17:38 in Istanbul on 14 December.
    expect(isDay('2026-12-14T12:30')).toBe(1);
    expect(isDay('2026-12-14T08:15')).toBe(0);
    expect(isDay('2026-12-14T17:30')).toBe(1);
    expect(isDay('2026-12-14T19:30')).toBe(0);
  });

  it('keeps everything else, and points without a time', () => {
    const point = withDaylight(istanbul('2026-12-14T12:30'));
    expect(point.current).toMatchObject({ temperature_2m: 19 });
    expect(withDaylight({ hourly: {} })).toEqual({ hourly: {} });
  });
});

describe('withCondition', () => {
  it('replaces the current code and nothing else', () => {
    const point = { current: { weather_code: 3, is_day: 1 }, hourly: {} };
    expect(withCondition(point, 'rain')).toEqual({
      current: { weather_code: 63, is_day: 1 },
      hourly: {},
    });
    expect(withCondition({ hourly: {} }, 'rain')).toEqual({ hourly: {} });
  });

  it('applies to Istanbul wherever it is served, and only to Istanbul', async () => {
    const at = new Date('2026-12-14T09:30:00Z');
    const server = await startFixtureServer(0, () => at, { condition: 'snow' });
    try {
      const code = (body: unknown): unknown =>
        (body as { current: { weather_code: unknown } }).current.weather_code;
      const one: unknown = await fetch(
        `${server.forecastUrl}?latitude=41.01&longitude=28.95`
      ).then(response => response.json());
      expect(code(one)).toBe(73);
      const many = (await fetch(
        `${server.forecastUrl}?latitude=41.01,48.85,40.71&longitude=28.95,2.35,-74.01`
      ).then(response => response.json())) as unknown[];
      expect(many.map(code)).toEqual([73, 3, 53]);
    } finally {
      await server.close();
    }
  });
});

describe('other climates', () => {
  it('serves each its own forecast, moved to now, and Istanbul elsewhere', async () => {
    const server = await startFixtureServer(
      0,
      () => new Date('2027-01-10T06:30:00Z')
    );
    try {
      const at = (latitude: number, longitude: number) =>
        fetch(
          `${server.forecastUrl}?latitude=${latitude}&longitude=${longitude}`
        ).then(response => response.json()) as Promise<{
          timezone: string;
          daily: { time: string[] };
        }>;
      const yakutsk = await at(62.0339, 129.7331);
      expect(yakutsk.timezone).toBe('Asia/Yakutsk');
      // Yesterday comes first: it was asked for with past_days=1.
      expect(yakutsk.daily.time.slice(0, 2)).toEqual([
        '2027-01-09',
        '2027-01-10',
      ]);
      expect((await at(-21.1707, 119.7444)).timezone).toBe('Australia/Perth');
      expect((await at(48.85, 2.35)).timezone).toBe('Europe/Istanbul');
    } finally {
      await server.close();
    }
  });
});

describe('the slow latitude', () => {
  it('answers late enough for the spinner to come up, with Istanbul', async () => {
    const server = await startFixtureServer();
    try {
      const start = performance.now();
      const body = (await fetch(
        `${server.forecastUrl}?latitude=${SLOW_LATITUDE}&longitude=0`
      ).then(response => response.json())) as { latitude: unknown };
      // A timer can fire a millisecond early; never more.
      expect(performance.now() - start).toBeGreaterThanOrEqual(SLOW_MS - 2);
      expect(body.latitude).toBe(41); // Istanbul, as saved
    } finally {
      await server.close();
    }
  });
});
