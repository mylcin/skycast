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
