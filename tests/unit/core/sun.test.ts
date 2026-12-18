import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  localClock,
  moonPosition,
  sunPosition,
  sunTimes,
  sunTimesOn,
} from '../../../src/core/sun.ts';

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

describe('the sky, anywhere and at any time', () => {
  const HOUR = 3_600_000;
  const anywhere = fc.record({
    latitude: fc.double({ min: -90, max: 90, noNaN: true }),
    longitude: fc.double({ min: -180, max: 180, noNaN: true }),
  });
  // SunCalc's series are fitted around 2000; a century either side is plenty.
  const instant = fc.integer({
    min: Date.parse('1950-01-01'),
    max: Date.parse('2100-01-01'),
  });

  it('puts the sun and the moon above or below a compass bearing', () => {
    fc.assert(
      fc.property(instant, anywhere, (at, place) => {
        for (const body of [sunPosition(at, place), moonPosition(at, place)]) {
          expect(body.elevation).toBeGreaterThanOrEqual(-90);
          expect(body.elevation).toBeLessThanOrEqual(90);
          expect(body.azimuth).toBeGreaterThanOrEqual(0);
          expect(body.azimuth).toBeLessThan(360);
        }
      })
    );
  });

  it('keeps the day’s events in order around the right noon', () => {
    fc.assert(
      fc.property(instant, anywhere, (at, place) => {
        const t = sunTimes(at, place);
        // Each pair happens together or not at all: polar day and night.
        for (const [morning, evening] of [
          [t.dawn, t.dusk],
          [t.sunrise, t.sunset],
          [t.goldenHourEnd, t.goldenHour],
        ]) {
          expect(morning === null).toBe(evening === null);
        }
        const events = [
          t.dawn,
          t.sunrise,
          t.goldenHourEnd,
          t.solarNoon,
          t.goldenHour,
          t.sunset,
          t.dusk,
        ].filter(event => event !== null);
        for (let i = 1; i < events.length; i++) {
          expect(events[i - 1]).toBeLessThan(events[i]!);
        }
        expect(Math.abs(t.solarNoon - at)).toBeLessThan(12.5 * HOUR);
      })
    );
  });

  it('has the sun on the horizon at sunrise and sunset', () => {
    fc.assert(
      fc.property(instant, anywhere, (at, place) => {
        const { sunrise, sunset } = sunTimes(at, place);
        for (const moment of [sunrise, sunset]) {
          if (moment === null) continue;
          // -0.833° is the horizon with refraction and the sun's radius.
          // sunTimes and sunPosition drift apart by about 0.01° a year from
          // 2000 (SunCalc's sidereal and solar rates), hence the 1°.
          const { elevation } = sunPosition(moment, place);
          expect(Math.abs(elevation + 0.833)).toBeLessThan(1);
        }
      })
    );
  });
});
