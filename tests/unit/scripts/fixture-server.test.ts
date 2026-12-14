import { describe, expect, it } from 'vitest';
import { withDaylight } from '../../../scripts/fixture-server.ts';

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
