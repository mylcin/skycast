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
    expect(air.daily[0]).toMatchObject({
      europeanAqiMax: 122,
      usAqiMax: 155,
      europeanAqiMaxTime: '2026-12-14T23:00',
      usAqiMaxTime: '2026-12-14T23:00',
    });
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
    expect(params?.get('past_days')).toBe('1');
    expect(params?.get('timezone')).toBe('auto');
    // The European data was there: no second question.
    expect(params?.has('domains')).toBe(false);
    expect(requests).toHaveLength(1);
  });

  it('reads yesterday’s dustiest hour, and still puts today first', async () => {
    // Saved with past_days=1, on the edge of an Australian desert.
    const saved = fixture('air-marble-bar') as AirPoint;
    const marbleBar = { latitude: -21.1707, longitude: 119.7444 };
    const now = at('2026-12-23T06:15:00Z');
    const air = async (body: AirPoint) => {
      serve(body);
      const provider = createOpenMeteoAirQuality({ http, now });
      return (await provider.airQuality(marbleBar)).air;
    };
    const calm = await air(saved);
    expect(calm.dustYesterday).toBe(1);
    expect(calm.daily[0]?.date).toBe('2026-12-23');
    // A storm at 15:00 yesterday counts; one today is not yesterday's.
    const storm = (hour: number): AirPoint => ({
      ...saved,
      hourly: {
        ...saved.hourly!,
        dust: saved.hourly!.dust!.map((dust, i) => (i === hour ? 310 : dust)),
      },
    });
    expect((await air(storm(15))).dustYesterday).toBe(310);
    expect((await air(storm(24 + 15))).dustYesterday).toBe(1);
    // Without dust by the hour, yesterday is unknown and the rest counts.
    const hourly = { ...saved.hourly! };
    delete hourly.dust;
    const unknown = await air({ ...saved, hourly });
    expect(unknown.dustYesterday).toBeNull();
    expect(unknown.daily).toEqual(calm.daily);
  });

  /**
   * As Open-Meteo answered on 14 December 2026: the European data ended at
   * midnight and every hour after read 0, while the global data had them.
   */
  const behind = (): AirPoint => {
    const point = fixture('air-istanbul') as AirPoint;
    const hourly = point.hourly!;
    const zero = (values: readonly (number | null)[]) => values.map(() => 0);
    return {
      ...point,
      current: {
        ...point.current!,
        european_aqi: 0,
        pm2_5: 0,
        pm10: 0,
        ozone: 0,
        nitrogen_dioxide: 0,
        dust: 0,
      },
      hourly: {
        ...hourly,
        european_aqi: zero(hourly.european_aqi),
        grass_pollen: zero(hourly.grass_pollen),
      },
    };
  };

  /** Answers from the European data unless asked for the global one. */
  function serveBehind(global: () => Response): URLSearchParams[] {
    const requests: URLSearchParams[] = [];
    server.use(
      mock.get(AIR_QUALITY_URL, ({ request }) => {
        const params = new URL(request.url).searchParams;
        requests.push(params);
        return params.get('domains') === 'cams_global'
          ? global()
          : HttpResponse.json(behind() as never);
      })
    );
    return requests;
  }

  it('asks the global data when the European data has no index for now', async () => {
    const requests = serveBehind(() =>
      HttpResponse.json(fixture('air-istanbul') as never)
    );
    const provider = createOpenMeteoAirQuality({ http, now: at() });
    const { air, freshness } = await provider.airQuality(istanbul);
    expect(air.current).toMatchObject({ europeanAqi: 52, pm25: 32 });
    expect(air.daily[0]).toMatchObject({ europeanAqiMax: 122 });
    expect(freshness.stale).toBe(false);
    expect(requests.map(params => params.get('domains'))).toEqual([
      null,
      'cams_global',
    ]);
    // The same question otherwise.
    const [first, second] = requests;
    second?.delete('domains');
    expect(second?.toString()).toBe(first?.toString());
  });

  it('keeps the European answer when the global data can’t be had', async () => {
    serveBehind(() => HttpResponse.json({ reason: 'down' }, { status: 503 }));
    const provider = createOpenMeteoAirQuality({ http, now: at() });
    const { air } = await provider.airQuality(istanbul);
    expect(air.current).toMatchObject({ europeanAqi: null, pm25: null });
  });

  it('stops when the question is called off while asking again', async () => {
    const controller = new AbortController();
    serveBehind(() => {
      controller.abort();
      return HttpResponse.error();
    });
    const provider = createOpenMeteoAirQuality({ http, now: at() });
    await expect(
      provider.airQuality(istanbul, controller.signal)
    ).rejects.toThrow();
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

  it('peaks today over the hours still ahead, and says when', () => {
    const point = fixture('air-istanbul') as AirPoint;
    const hourly = point.hourly!;
    // Today: 90 at 03:00, already past at noon; then 60 at 18:00 and
    // again at 20:00. Tomorrow: 70 at 06:00.
    const european = hourly.european_aqi.map((_, i) =>
      i === 3 ? 90 : i === 18 || i === 20 ? 60 : i === 30 ? 70 : 20
    );
    const air = toAirQuality({
      ...point,
      current: { ...point.current!, time: '2026-12-14T12:00' },
      hourly: { ...hourly, european_aqi: european },
    });
    expect(air.daily[0]).toMatchObject({
      europeanAqiMax: 60,
      europeanAqiMaxTime: '2026-12-14T18:00',
    });
    expect(air.daily[1]).toMatchObject({
      europeanAqiMax: 70,
      europeanAqiMaxTime: '2026-12-15T06:00',
    });
    // The current hour still counts: it is the one people are in.
    const atPeak = toAirQuality({
      ...point,
      current: { ...point.current!, time: '2026-12-14T18:00' },
      hourly: { ...hourly, european_aqi: european },
    });
    expect(atPeak.daily[0]?.europeanAqiMaxTime).toBe('2026-12-14T18:00');
    // Without a current hour, the whole day counts.
    const withoutNow: AirPoint = { ...point };
    delete withoutNow.current;
    const whole = toAirQuality({
      ...withoutNow,
      hourly: { ...hourly, european_aqi: european },
    });
    expect(whole.daily[0]).toMatchObject({
      europeanAqiMax: 90,
      europeanAqiMaxTime: '2026-12-14T03:00',
    });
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
