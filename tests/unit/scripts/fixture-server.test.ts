import { describe, expect, it } from 'vitest';
import {
  startFixtureServer,
  withCondition,
  withDaylight,
} from '../../../scripts/fixture-server.ts';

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
