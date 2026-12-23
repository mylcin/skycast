import { describe, expect, it } from 'vitest';
import type {
  DailyForecast,
  HourlyForecast,
  WeatherReport,
} from '../../../src/core/models.ts';
import { advisoriesFor, tipFor } from '../../../src/core/tips.ts';
import {
  airReport,
  decemberReport,
  istanbulReport,
} from '../../helpers/reports.ts';

const base = await istanbulReport();
const imperial = await istanbulReport('imperial');

/** The Istanbul report at 00:30, with changes to now, hours and days. */
function adjust(
  report: WeatherReport,
  change: {
    current?: Partial<NonNullable<WeatherReport['current']>>;
    hour?: (hour: HourlyForecast, index: number) => Partial<HourlyForecast>;
    day?: (day: DailyForecast, index: number) => Partial<DailyForecast>;
  }
): WeatherReport {
  return {
    ...report,
    current: { ...report.current!, ...change.current },
    hourly: report.hourly.map((hour, i) => ({
      ...hour,
      ...change.hour?.(hour, i),
    })),
    daily: report.daily.map((day, i) => ({ ...day, ...change.day?.(day, i) })),
  };
}

const wetFrom = (from: number) => (_: HourlyForecast, i: number) =>
  i >= from ? { precipitationProbability: 80, precipitation: 1.2 } : {};

describe('tips', () => {
  it('says nothing on a mild, dry night', () => {
    expect(tipFor(base)).toBeNull();
  });

  it('suggests an umbrella from the first likely wet hour', () => {
    const later = adjust(base, { hour: wetFrom(3) });
    expect(tipFor(later)).toEqual({
      kind: 'umbrella',
      from: later.hourly[3]?.time,
      thisHour: false,
    });
    expect(tipFor(adjust(base, { hour: wetFrom(0) }))).toMatchObject({
      kind: 'umbrella',
      thisHour: true,
    });
  });

  it('needs both the chance and the amount, and not snow', () => {
    expect(
      tipFor(
        adjust(base, {
          hour: () => ({ precipitationProbability: 80, precipitation: 0.1 }),
        })
      )
    ).toBeNull();
    expect(
      tipFor(
        adjust(base, {
          hour: () => ({ precipitationProbability: 40, precipitation: 3 }),
        })
      )
    ).toBeNull();
    expect(
      tipFor(
        adjust(base, {
          hour: () => ({
            precipitationProbability: 90,
            precipitation: 3,
            weatherCode: 73,
          }),
        })
      )
    ).toBeNull();
    // Beyond the 12-hour window.
    expect(tipFor(adjust(base, { hour: wetFrom(12) }))).toBeNull();
  });

  it('suggests sunscreen in daylight when UV reaches 6', () => {
    const sunny = adjust(base, {
      current: { isDay: true },
      day: () => ({ uvIndexMax: 6.6 }),
    });
    expect(tipFor(sunny)).toEqual({ kind: 'sunscreen', uvIndex: 7 });
    expect(tipFor(adjust(sunny, { current: { isDay: false } }))).toBeNull();
    expect(
      tipFor(adjust(sunny, { day: () => ({ uvIndexMax: 5.4 }) }))
    ).toBeNull();
    // An umbrella matters more.
    expect(tipFor(adjust(sunny, { hour: wetFrom(1) }))?.kind).toBe('umbrella');
  });

  it('suggests a jacket when it feels like 10° or less', () => {
    expect(tipFor(adjust(base, { current: { feelsLike: 9.6 } }))).toEqual({
      kind: 'jacket',
      feelsLike: 9.6,
    });
    expect(tipFor(adjust(imperial, { current: { feelsLike: 50 } }))?.kind).toBe(
      'jacket'
    );
    expect(tipFor(adjust(imperial, { current: { feelsLike: 51 } }))).toBeNull();
  });

  it('has nothing to say without current conditions', () => {
    expect(tipFor({ ...base, current: null })).toBeNull();
  });
});

describe('advisories', () => {
  it('finds none on an ordinary day', async () => {
    expect(advisoriesFor(base)).toEqual([]);
    expect(advisoriesFor(await decemberReport(), await airReport())).toEqual(
      []
    );
  });

  it('warns of frost, and of ice when a freezing day is wet', () => {
    const cold = adjust(base, {
      day: (_, i) =>
        i === 1
          ? { temperatureMin: -2, precipitationSum: 1 }
          : { temperatureMin: 0.5, precipitationSum: 0 },
    });
    expect(advisoriesFor(cold)).toEqual([
      { kind: 'frost', date: cold.daily[1]?.date, low: -2, repeated: false },
      { kind: 'ice', date: cold.daily[1]?.date, repeated: false },
    ]);
    const imperialCold = adjust(imperial, {
      day: () => ({ temperatureMin: 32 }),
    });
    expect(
      advisoriesFor(imperialCold).filter(a => a.kind === 'frost')
    ).toHaveLength(2);
  });

  it('warns of ice with freezing rain', () => {
    const glaze = adjust(base, {
      day: (_, i) => (i === 0 ? { weatherCode: 67 } : {}),
    });
    expect(advisoriesFor(glaze)).toEqual([
      { kind: 'ice', date: glaze.daily[0]?.date, repeated: false },
    ]);
  });

  it('warns of an extremely hot day from 35 °C (95 °F)', () => {
    const hot = adjust(base, {
      day: (_, i) => ({ temperatureMax: i === 0 ? 35 : 34.9 }),
    });
    expect(advisoriesFor(hot)).toEqual([
      { kind: 'heat', date: hot.daily[0]?.date, high: 35, repeated: false },
    ]);
    expect(
      advisoriesFor(adjust(imperial, { day: () => ({ temperatureMax: 95 }) }))
    ).toHaveLength(2);
  });

  it('only looks at today and tomorrow', () => {
    const later = adjust(base, {
      day: (_, i) => (i === 2 ? { temperatureMin: -5 } : {}),
    });
    expect(advisoriesFor(later)).toEqual([]);
  });

  it('warns of desert dust above 45 µg/m³', async () => {
    const dusty = await airReport(air => ({
      ...air,
      current: air.current && { ...air.current, dust: 120 },
    }));
    expect(advisoriesFor(base, dusty)).toEqual([
      { kind: 'dust', dust: 120, repeated: false },
    ]);
    expect(advisoriesFor(base, null)).toEqual([]);
  });

  describe('compared with the day before', () => {
    /** Yesterday's, today's and tomorrow's day, from one Istanbul day. */
    const days = (
      report: WeatherReport,
      [yesterday, today, tomorrow]: readonly Partial<DailyForecast>[]
    ): WeatherReport => {
      const [first, second] = report.daily;
      return {
        ...report,
        yesterday: { ...first!, date: '2026-09-26', ...yesterday },
        daily: [
          { ...first!, ...today },
          { ...second!, ...tomorrow },
        ],
      };
    };
    const repeated = (report: WeatherReport) =>
      advisoriesFor(report).map(a => [
        a.kind,
        'date' in a ? a.date.slice(-2) : '',
        a.repeated,
      ]);
    const dry = { precipitationSum: 0 };
    const low = (temperatureMin: number) => ({ temperatureMin, ...dry });

    it('repeats a frost no worse than the day before', () => {
      expect(repeated(days(base, [low(-4), low(-6), low(-2)]))).toEqual([
        ['frost', '27', true],
        ['frost', '28', true],
      ]);
    });

    it('says it again when it is 5 °C (9 °F) colder', () => {
      expect(repeated(days(base, [low(-4), low(-9), low(-14)]))).toEqual([
        ['frost', '27', false],
        ['frost', '28', false],
      ]);
      expect(repeated(days(imperial, [low(28), low(20), low(11)]))).toEqual([
        ['frost', '27', true],
        ['frost', '28', false],
      ]);
      // In the whole degrees people read: -2° and -7°.
      expect(repeated(days(base, [low(-2.4), low(-6.6), low(9)]))).toEqual([
        ['frost', '27', false],
      ]);
    });

    it('says the first frost after a day without, and only then', () => {
      expect(repeated(days(base, [low(3), low(-1), low(-1)]))).toEqual([
        ['frost', '27', false],
        ['frost', '28', true],
      ]);
      expect(repeated(days(base, [low(-1), low(3), low(-1)]))).toEqual([
        ['frost', '28', false],
      ]);
    });

    it('counts freezing rain as worse ice than a wet, frosty day', () => {
      const icy = { temperatureMin: -1, precipitationSum: 2 };
      const glaze = { ...icy, weatherCode: 67 };
      const ice = (report: WeatherReport) =>
        repeated(report).filter(([kind]) => kind === 'ice');
      expect(ice(days(base, [icy, icy, glaze]))).toEqual([
        ['ice', '27', true],
        ['ice', '28', false],
      ]);
      expect(ice(days(base, [glaze, icy, icy]))).toEqual([
        ['ice', '27', true],
        ['ice', '28', true],
      ]);
    });

    it('does the same for heat', () => {
      const high = (temperatureMax: number) => ({ temperatureMax });
      expect(repeated(days(base, [high(38), high(42), high(47)]))).toEqual([
        ['heat', '27', true],
        ['heat', '28', false],
      ]);
    });

    it('and for dust, against yesterday’s dustiest hour', async () => {
      const dust = async (now: number, dustYesterday?: number | null) => {
        const air = await airReport(a => ({
          ...a,
          current: a.current && { ...a.current, dust: now },
          ...(dustYesterday !== undefined && { dustYesterday }),
        }));
        return advisoriesFor(base, air).map(a => a.repeated);
      };
      expect(await dust(120, 90)).toEqual([true]);
      expect(await dust(135, 90)).toEqual([false]);
      expect(await dust(60, 44)).toEqual([false]);
      expect(await dust(60, null)).toEqual([false]);
      expect(await dust(60)).toEqual([false]);
    });
  });
});
