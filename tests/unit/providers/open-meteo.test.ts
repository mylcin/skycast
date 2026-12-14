import { http as mock, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  InvalidResponseError,
  UpstreamError,
} from '../../../src/core/errors.ts';
import { createHttpClient } from '../../../src/infra/http.ts';
import {
  createOpenMeteo,
  FORECAST_URL,
  GEOCODING_URL,
} from '../../../src/providers/open-meteo/index.ts';
import { toForecast } from '../../../src/providers/open-meteo/mappers.ts';
import { forecastResponse } from '../../../src/providers/open-meteo/schemas.ts';
import { fixture } from '../../helpers/fixtures.ts';
import { server } from '../../helpers/msw.ts';

const http = createHttpClient({ userAgent: 'test', retries: 0 });
// The fixtures were fetched at 00:30 in Istanbul (UTC+3).
const now = () => new Date('2026-09-26T21:30:00Z');
const { weather, geocoding } = createOpenMeteo({ http, now });
const istanbul = { latitude: 41.01384, longitude: 28.94966 };

describe('geocoding', () => {
  it('sends a normalized query and maps results', async () => {
    let params: URLSearchParams | undefined;
    server.use(
      mock.get(GEOCODING_URL, ({ request }) => {
        params = new URL(request.url).searchParams;
        return HttpResponse.json(fixture('geo-istanbul-tr'));
      })
    );
    const results = await geocoding.search({
      name: 'İstanbul',
      language: 'tr-TR',
      countryCode: 'tr',
    });
    expect(Object.fromEntries(params!)).toEqual({
      name: 'İstanbul',
      count: '10',
      language: 'tr',
      format: 'json',
      countryCode: 'TR',
    });
    expect(results[0]).toEqual({
      id: 745044,
      name: 'İstanbul',
      latitude: 41.01384,
      longitude: 28.94966,
      region: 'İstanbul',
      country: 'Türkiye Cumhuriyeti',
      countryCode: 'TR',
      timezone: 'Europe/Istanbul',
      population: 15701602,
      featureCode: 'PPLA',
    });
  });

  it('returns an empty list when nothing matches (the API omits "results")', async () => {
    server.use(
      mock.get(GEOCODING_URL, () => HttpResponse.json(fixture('geo-not-found')))
    );
    expect(
      await geocoding.search({ name: 'Xyzzyqqq', language: 'en' })
    ).toEqual([]);
  });

  it('drops empty admin names and zero populations', async () => {
    server.use(
      mock.get(GEOCODING_URL, () =>
        HttpResponse.json({
          results: [
            {
              id: 1,
              name: 'X',
              latitude: 0,
              longitude: 0,
              admin1: '',
              population: 0,
              country_code: 'gb',
            },
          ],
        })
      )
    );
    const [place] = await geocoding.search({ name: 'X', language: 'en' });
    expect(place).toEqual({
      id: 1,
      name: 'X',
      latitude: 0,
      longitude: 0,
      countryCode: 'GB',
    });
  });

  it('strips control characters that could drive the terminal', async () => {
    server.use(
      mock.get(GEOCODING_URL, () =>
        HttpResponse.json({
          results: [
            {
              id: 1,
              name: 'Par\u001b[2Jis',
              latitude: 0,
              longitude: 0,
              admin1: '\u009b31m\u0007',
              country: 'Fr\u0000ance\n',
            },
          ],
        })
      )
    );
    const [place] = await geocoding.search({ name: 'Paris', language: 'en' });
    expect(place).toEqual({
      id: 1,
      name: 'Par[2Jis',
      latitude: 0,
      longitude: 0,
      region: '31m',
      country: 'France',
    });
  });
});

describe('forecast', () => {
  it('requests every variable the schema reads, in local time', async () => {
    let params: URLSearchParams | undefined;
    server.use(
      mock.get(FORECAST_URL, ({ request }) => {
        params = new URL(request.url).searchParams;
        return HttpResponse.json(fixture('forecast-istanbul'));
      })
    );
    await weather.forecast([istanbul], { current: true, days: 7, hours: 48 });
    expect(params!.get('latitude')).toBe('41.0138');
    expect(params!.get('longitude')).toBe('28.9497');
    expect(params!.get('timezone')).toBe('auto');
    // A spare day, trimmed again after parsing.
    expect(params!.get('forecast_days')).toBe('8');
    // One spare hour for zones where the API starts an hour early.
    expect(params!.get('forecast_hours')).toBe('49');
    expect(params!.get('current')?.split(',')).toContain(
      'apparent_temperature'
    );
    expect(params!.get('daily')?.split(',')).toContain('sunrise');
    expect(params!.get('hourly')?.split(',')).toEqual(
      expect.arrayContaining(['precipitation_probability', 'wind_gusts_10m'])
    );
  });

  it('leaves out hourly and current data that was not asked for', async () => {
    let params: URLSearchParams | undefined;
    server.use(
      mock.get(FORECAST_URL, ({ request }) => {
        params = new URL(request.url).searchParams;
        const body = fixture('forecast-istanbul') as Record<string, unknown>;
        return HttpResponse.json({
          ...body,
          current: undefined,
          hourly: undefined,
        });
      })
    );
    const { forecasts } = await weather.forecast([istanbul], {
      current: false,
      days: 3,
      hours: 0,
    });
    expect(params!.has('hourly')).toBe(false);
    expect(params!.has('current')).toBe(false);
    expect(forecasts[0]).toMatchObject({ current: null, hourly: [] });
  });

  it('maps a real response', async () => {
    server.use(
      mock.get(FORECAST_URL, () =>
        HttpResponse.json(fixture('forecast-istanbul'))
      )
    );
    const { forecasts, freshness } = await weather.forecast([istanbul], {
      current: true,
      days: 7,
      hours: 48,
    });
    const [forecast] = forecasts;
    expect(freshness.cached).toBe(false);
    expect(forecast).toMatchObject({
      timezone: 'Europe/Istanbul',
      utcOffsetSeconds: 10800,
    });
    expect(forecast?.current).toEqual({
      time: '2026-09-27T00:30',
      temperature: 19.4,
      feelsLike: 18.6,
      humidity: 78,
      windSpeed: 17.7,
      windGusts: 31.3,
      windDirection: 39,
      weatherCode: 3,
      isDay: false,
      uvIndex: 0,
      precipitation: 0,
      pressure: 1018.4,
      cloudCover: 100,
      // This answer predates dew point; older cached answers parse too.
      dewPoint: null,
    });
    expect(forecast?.daily).toHaveLength(7);
    expect(forecast?.daily[0]).toMatchObject({
      date: '2026-09-27',
      temperatureMax: 19.7,
      sunrise: '2026-09-27T06:56',
      sunset: '2026-09-27T18:53',
    });
    expect(forecast?.hourly).toHaveLength(48);
  });

  it('starts at the current local hour in half-hour time zones', async () => {
    // Delhi (UTC+5:30) at 03:15: the API answers from 02:00.
    const body = {
      timezone: 'Asia/Kolkata',
      utc_offset_seconds: 19800,
      hourly: {
        time: [
          '2026-09-27T02:00',
          '2026-09-27T03:00',
          '2026-09-27T04:00',
          '2026-09-27T05:00',
        ],
        temperature_2m: [25, 26, 27, 28],
        apparent_temperature: [25, 26, 27, 28],
        precipitation_probability: [0, 0, 0, 0],
        precipitation: [0, 0, 0, 0],
        weather_code: [0, 0, 0, 0],
        is_day: [0, 0, 0, 0],
        wind_speed_10m: [5, 5, 5, 5],
      },
    };
    server.use(mock.get(FORECAST_URL, () => HttpResponse.json(body)));
    const delhi = createOpenMeteo({
      http,
      now: () => new Date('2026-09-26T21:45:00Z'),
    });
    const { forecasts } = await delhi.weather.forecast(
      [{ latitude: 28.61, longitude: 77.21 }],
      { current: false, days: 1, hours: 3 }
    );
    expect(forecasts[0]?.hourly.map(h => h.time.slice(11))).toEqual([
      '03:00',
      '04:00',
      '05:00',
    ]);
    // An answer without gusts still parses; they are just unknown.
    expect(forecasts[0]?.hourly.map(h => h.windGusts)).toEqual([
      null,
      null,
      null,
    ]);
  });

  it('drops days that are already over in an old answer', async () => {
    server.use(
      mock.get(FORECAST_URL, () =>
        HttpResponse.json(fixture('forecast-istanbul'))
      )
    );
    const nextDay = createOpenMeteo({
      http,
      now: () => new Date('2026-09-27T21:30:00Z'),
    });
    const { forecasts } = await nextDay.weather.forecast([istanbul], {
      current: true,
      days: 7,
      hours: 48,
    });
    expect(forecasts[0]?.daily[0]?.date).toBe('2026-09-28');
    expect(forecasts[0]?.daily).toHaveLength(6);
    expect(forecasts[0]?.hourly[0]?.time).toBe('2026-09-28T00:00');
  });

  it('batches several points and keeps their order', async () => {
    let latitude: string | null = null;
    server.use(
      mock.get(FORECAST_URL, ({ request }) => {
        latitude = new URL(request.url).searchParams.get('latitude');
        return HttpResponse.json(fixture('forecast-compare'));
      })
    );
    const { forecasts } = await weather.forecast(
      [
        istanbul,
        { latitude: 48.85341, longitude: 2.3488 },
        { latitude: 40.71427, longitude: -74.00597 },
      ],
      { current: true, days: 1, hours: 0 }
    );
    expect(latitude).toBe('41.0138,48.8534,40.7143');
    expect(forecasts.map(f => f.timezone)).toEqual([
      'Europe/Istanbul',
      'Europe/Paris',
      'America/New_York',
    ]);
  });

  it('fails when the API returns the wrong number of forecasts', async () => {
    server.use(
      mock.get(FORECAST_URL, () =>
        HttpResponse.json(fixture('forecast-istanbul'))
      )
    );
    await expect(
      weather.forecast([istanbul, istanbul], {
        current: true,
        days: 1,
        hours: 0,
      })
    ).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it('surfaces the API error reason', async () => {
    server.use(
      mock.get(FORECAST_URL, () =>
        HttpResponse.json(fixture('forecast-error-400'), { status: 400 })
      )
    );
    const error = await weather
      .forecast([{ latitude: 95, longitude: 0 }], {
        current: true,
        days: 1,
        hours: 0,
      })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UpstreamError);
    expect(error).toMatchObject({
      reason: 'Latitude must be in range of -90 to 90°. Given: 95.0.',
    });
  });

  it('rejects a response missing required fields', async () => {
    server.use(
      mock.get(FORECAST_URL, () => HttpResponse.json({ timezone: 'UTC' }))
    );
    await expect(
      weather.forecast([istanbul], { current: true, days: 1, hours: 0 })
    ).rejects.toThrow(/utc_offset_seconds/);
  });
});

describe('yesterday, the moon and the newer variables', () => {
  // Fetched at 23:45 in Istanbul on 13 December 2026, with past_days=1.
  const december = () => new Date('2026-12-13T20:45:00Z');
  const provider = createOpenMeteo({ http, now: december }).weather;

  it('asks for the past day only when yesterday is wanted', async () => {
    const asked: (string | null)[] = [];
    server.use(
      mock.get(FORECAST_URL, ({ request }) => {
        asked.push(new URL(request.url).searchParams.get('past_days'));
        return HttpResponse.json(fixture('forecast-istanbul-past-day'));
      })
    );
    await provider.forecast([istanbul], { current: true, days: 2, hours: 13 });
    await provider.forecast(
      [istanbul],
      { current: true, days: 2, hours: 13, yesterday: true },
      undefined
    );
    expect(asked).toEqual([null, '1']);
  });

  it('keeps yesterday apart from the days ahead', async () => {
    server.use(
      mock.get(FORECAST_URL, () =>
        HttpResponse.json(fixture('forecast-istanbul-past-day'))
      )
    );
    const {
      forecasts: [forecast],
    } = await provider.forecast([istanbul], {
      current: true,
      days: 2,
      hours: 13,
      yesterday: true,
    });
    expect(forecast?.daily.map(day => day.date)).toEqual([
      '2026-12-13',
      '2026-12-14',
    ]);
    expect(forecast?.yesterday).toMatchObject({
      date: '2026-12-12',
      temperatureMax: 13.2,
    });
    expect(forecast?.current?.dewPoint).toBe(0.8);
    expect(forecast?.daily[0]).toMatchObject({
      windGustsMax: 37.8,
      snowfallSum: 0,
      moon: { phase: 0.13, rise: '2026-12-13T11:31', set: '2026-12-13T21:32' },
    });
  });

  it('has no yesterday when it was not asked for', async () => {
    server.use(
      mock.get(FORECAST_URL, () =>
        HttpResponse.json(fixture('forecast-istanbul-past-day'))
      )
    );
    const {
      forecasts: [forecast],
    } = await provider.forecast([istanbul], {
      current: true,
      days: 2,
      hours: 13,
    });
    expect(forecast?.yesterday).toBeUndefined();
    expect(forecast?.daily[0]?.date).toBe('2026-12-13');
  });
});

describe('toForecast', () => {
  it('has no sunrise or sunset during polar night', () => {
    const [point] = forecastResponse.parse({
      timezone: 'Antarctica/Troll',
      utc_offset_seconds: 7200,
      daily: {
        time: ['2026-06-26'],
        weather_code: [3],
        temperature_2m_max: [-40],
        temperature_2m_min: [-50],
        sunrise: ['2026-06-26T00:00'],
        sunset: ['2026-06-26T00:00'],
        daylight_duration: [0],
        uv_index_max: [0],
        precipitation_sum: [0],
        precipitation_probability_max: [null],
        wind_speed_10m_max: [10],
        wind_direction_10m_dominant: [180],
      },
    });
    const forecast = toForecast(point!);
    expect(forecast.daily[0]).toMatchObject({
      sunrise: null,
      sunset: null,
      daylightSeconds: 0,
    });
  });

  it('skips days without temperatures', () => {
    const body = fixture('forecast-istanbul') as {
      daily: Record<string, unknown[]>;
    };
    body.daily.temperature_2m_max![1] = null;
    const [point] = forecastResponse.parse(body);
    const forecast = toForecast(point!);
    expect(forecast.daily).toHaveLength(6);
  });
});
