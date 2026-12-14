import { http as mock, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { createHttpClient } from '../../../src/infra/http.ts';
import {
  AIR_QUALITY_URL,
  createOpenMeteoAirQuality,
  toAirQuality,
  type AirPoint,
} from '../../../src/providers/open-meteo/air-quality.ts';
import { fixture } from '../../helpers/fixtures.ts';
import { server } from '../../helpers/msw.ts';

const http = createHttpClient({ userAgent: 'test', retries: 0 });
const istanbul = { latitude: 41.01384, longitude: 28.94966 };
/** 08:30 in Istanbul on 14 December, when the fixture was saved. */
const at =
  (iso = '2026-12-14T05:30:00Z') =>
  () =>
    new Date(iso);

function serve(body: unknown = fixture('air-istanbul')): URLSearchParams[] {
  const requests: URLSearchParams[] = [];
  server.use(
    mock.get(AIR_QUALITY_URL, ({ request }) => {
      requests.push(new URL(request.url).searchParams);
      return HttpResponse.json(body as never);
    })
  );
  return requests;
}

describe('Open-Meteo air quality', () => {
  it('maps a real answer', async () => {
    const requests = serve();
    const provider = createOpenMeteoAirQuality({ http, now: at() });
    const { air } = await provider.airQuality(istanbul);
    expect(air.timezone).toBe('Europe/Istanbul');
    expect(air.current).toEqual({
      time: '2026-12-14T08:00',
      europeanAqi: 52,
      usAqi: 119,
      pm25: 32,
      pm10: 45.6,
      ozone: 10,
      nitrogenDioxide: 46.7,
      dust: 0,
    });
    expect(air.daily.map(d => d.date)).toEqual(['2026-12-14', '2026-12-15']);
    expect(air.daily[0]).toMatchObject({ europeanAqiMax: 122, usAqiMax: 155 });
    expect(air.daily[0]?.pollen.grass).toBe(0);

    const params = requests[0];
    expect(params?.get('latitude')).toBe('41.0138');
    expect(params?.get('current')?.split(',')).toEqual([
      'european_aqi',
      'us_aqi',
      'pm2_5',
      'pm10',
      'ozone',
      'nitrogen_dioxide',
      'dust',
    ]);
    expect(params?.get('hourly')?.split(',')).toContain('olive_pollen');
    expect(params?.get('forecast_days')).toBe('3');
    expect(params?.get('timezone')).toBe('auto');
  });

  it('drops days that are past at the place', async () => {
    serve();
    // 00:30 on the 15th in Istanbul.
    const provider = createOpenMeteoAirQuality({
      http,
      now: at('2026-12-14T21:30:00Z'),
    });
    const { air } = await provider.airQuality(istanbul);
    expect(air.daily.map(d => d.date)).toEqual(['2026-12-15']);
  });

  it('averages pollen over the day and keeps the worst AQI hour', () => {
    const point = fixture('air-istanbul') as AirPoint;
    const hourly = point.hourly!;
    const grass = hourly.grass_pollen.map((_, i) => (i < 12 ? 10 : 30));
    const air = toAirQuality({
      ...point,
      hourly: {
        ...hourly,
        grass_pollen: grass,
        birch_pollen: hourly.birch_pollen.map(() => null),
      },
    });
    expect(air.daily[0]?.pollen.grass).toBe(20);
    expect(air.daily[0]?.pollen.birch).toBeNull();
  });

  it('reads the zeros sent while CAMS data is missing as no reading', () => {
    // As Open-Meteo answered for Istanbul on 14 December 2026, 15:00: every
    // European value 0, the US index not, and the day's hours mostly 0.
    const point = fixture('air-istanbul') as AirPoint;
    const hourly = point.hourly!;
    const air = toAirQuality({
      ...point,
      current: {
        time: '2026-12-14T15:00',
        european_aqi: 0,
        us_aqi: 96,
        pm2_5: 0,
        pm10: 0,
        ozone: 0,
        nitrogen_dioxide: 0,
        dust: 0,
      },
      hourly: {
        ...hourly,
        european_aqi: hourly.european_aqi.map((_, i) =>
          i < 24 ? 0 : i === 30 ? 84 : 0
        ),
        us_aqi: hourly.us_aqi.map(() => 0),
      },
    });
    expect(air.current).toEqual({
      time: '2026-12-14T15:00',
      europeanAqi: null,
      usAqi: 96,
      pm25: null,
      pm10: null,
      ozone: null,
      nitrogenDioxide: null,
      dust: null,
    });
    expect(air.daily[0]).toMatchObject({
      europeanAqiMax: null,
      usAqiMax: null,
    });
    expect(air.daily[1]).toMatchObject({ europeanAqiMax: 84 });
  });

  it('keeps a real zero next to a real index', () => {
    const point = fixture('air-istanbul') as AirPoint;
    const air = toAirQuality({
      ...point,
      current: { ...point.current!, dust: 0, ozone: 0 },
    });
    expect(air.current).toMatchObject({ europeanAqi: 52, dust: 0, ozone: 0 });
  });

  it('reads an answer without current or hourly data', () => {
    const { timezone, utc_offset_seconds } = fixture(
      'air-istanbul'
    ) as AirPoint;
    expect(toAirQuality({ timezone, utc_offset_seconds })).toEqual({
      timezone,
      utcOffsetSeconds: utc_offset_seconds,
      current: null,
      daily: [],
    });
  });
});
