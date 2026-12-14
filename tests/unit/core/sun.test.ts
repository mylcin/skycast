import { describe, expect, it } from 'vitest';
import { localClock, sunTimesOn } from '../../../src/core/sun.ts';

const istanbul = { latitude: 41.0138, longitude: 28.9497 };
const clock = (ms: number | null, offset: number): string | null =>
  ms === null ? null : localClock(ms, offset);

describe('sun times', () => {
  it('agrees with the forecast’s sunrise and sunset within two minutes', () => {
    // Open-Meteo: 06:56 and 18:53 on 27 September, 08:20 and 17:36 on 13 December.
    const minutes = (hhmm: string | null) => {
      const [h, m] = (hhmm ?? '').split(':').map(Number);
      return (h ?? 0) * 60 + (m ?? 0);
    };
    for (const [date, rise, set] of [
      ['2026-09-27', '06:56', '18:53'],
      ['2026-12-13', '08:20', '17:36'],
    ] as const) {
      const times = sunTimesOn(date, istanbul, 10_800);
      expect(
        Math.abs(minutes(clock(times.sunrise, 10_800)) - minutes(rise))
      ).toBeLessThanOrEqual(2);
      expect(
        Math.abs(minutes(clock(times.sunset, 10_800)) - minutes(set))
      ).toBeLessThanOrEqual(2);
    }
  });

  it('puts dawn before sunrise, noon between, and dusk after sunset', () => {
    const t = sunTimesOn('2026-12-13', istanbul, 10_800);
    expect(clock(t.dawn, 10_800)).toBe('07:50');
    expect(clock(t.solarNoon, 10_800)).toBe('12:59');
    expect(clock(t.dusk, 10_800)).toBe('18:08');
    expect(t.dawn! < t.sunrise! && t.sunrise! < t.goldenHourEnd!).toBe(true);
    expect(t.goldenHour! < t.sunset! && t.sunset! < t.dusk!).toBe(true);
  });

  it('has twilight but no sunrise in polar night', () => {
    const tromso = sunTimesOn(
      '2026-12-13',
      { latitude: 69.65, longitude: 18.96 },
      3600
    );
    expect(tromso.sunrise).toBeNull();
    expect(tromso.sunset).toBeNull();
    expect(clock(tromso.dawn, 3600)).toBe('09:21');
    expect(clock(tromso.solarNoon, 3600)).toBe('11:39');
  });

  it('formats the place’s clock across midnight and half-hour zones', () => {
    expect(localClock(Date.parse('2026-12-13T22:30:00Z'), 10_800)).toBe(
      '01:30'
    );
    expect(localClock(Date.parse('2026-12-13T06:00:00Z'), 19_800)).toBe(
      '11:30'
    );
  });
});
