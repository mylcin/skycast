import { createAirService } from '../../src/core/air-service.ts';
import type {
  AirQuality,
  AirReport,
  Forecast,
  Location,
  WeatherReport,
} from '../../src/core/models.ts';
import { createWeatherService } from '../../src/core/weather-service.ts';
import { getMessages, type Lang } from '../../src/i18n/index.ts';
import {
  toAirQuality,
  type AirPoint,
} from '../../src/providers/open-meteo/air-quality.ts';
import { toForecast } from '../../src/providers/open-meteo/mappers.ts';
import { forecastResponse } from '../../src/providers/open-meteo/schemas.ts';
import type { WeatherProvider } from '../../src/providers/types.ts';
import type { RenderContext } from '../../src/renderers/context.ts';
import { createPaint, type ColorLevel } from '../../src/renderers/paint.ts';
import { getSymbols } from '../../src/renderers/symbols.ts';
import { fixture, places } from './fixtures.ts';

const GEONAMES = {
  text: 'Location data based on GeoNames.org',
  url: 'https://www.geonames.org/',
  license: 'CC BY 4.0',
  names: ['GeoNames.org'],
};

/** A provider that answers from saved forecast fixtures. */
export function fixtureWeather(
  name: string,
  adjust: (forecast: Forecast) => Forecast = forecast => forecast,
  fetchedAt = new Date('2026-09-26T21:30:00Z')
): WeatherProvider {
  const forecasts = forecastResponse
    .parse(fixture(name))
    .map(toForecast)
    .map(adjust);
  return {
    id: 'fixture',
    attribution: {
      text: 'Weather data by Open-Meteo.com',
      url: 'https://open-meteo.com/',
      license: 'CC BY 4.0',
      names: ['Open-Meteo.com'],
    },
    maxDays: 16,
    maxHours: 384,
    forecast: points =>
      Promise.resolve({
        forecasts: forecasts.slice(0, points.length),
        freshness: {
          fetchedAt,
          cached: false,
          stale: false,
        },
      }),
  };
}

export function place(fixtureName: string): Location {
  const [first] = places(fixtureName);
  if (!first) throw new Error(`no places in ${fixtureName}`);
  return first;
}

export async function istanbulReport(
  units: 'metric' | 'imperial' = 'metric',
  lang: Lang = 'en'
): Promise<WeatherReport> {
  const service = createWeatherService({
    weather: fixtureWeather('forecast-istanbul'),
    geocodingAttribution: GEONAMES,
  });
  const [report] = await service.reports(
    [place(lang === 'tr' ? 'geo-istanbul-tr' : 'geo-istanbul-en')],
    { current: true, days: 7, hours: 48 },
    { units }
  );
  return report!;
}

/**
 * Istanbul at 23:45 on 13 December 2026, asked with yesterday (past_days=1):
 * colder than the day before, with a waxing crescent moon.
 */
export async function decemberReport(
  units: 'metric' | 'imperial' = 'metric',
  lang: Lang = 'en'
): Promise<WeatherReport> {
  const service = createWeatherService({
    weather: fixtureWeather(
      'forecast-istanbul-past-day',
      ({ daily: [yesterday, ...daily], ...forecast }) => ({
        ...forecast,
        daily,
        ...(yesterday && { yesterday }),
      }),
      new Date('2026-12-13T20:45:00Z')
    ),
    geocodingAttribution: GEONAMES,
  });
  const [report] = await service.reports(
    [place(lang === 'tr' ? 'geo-istanbul-tr' : 'geo-istanbul-en')],
    { current: true, days: 2, hours: 13, yesterday: true },
    { units }
  );
  return report!;
}

export async function compareReports(
  units: 'metric' | 'imperial' = 'metric'
): Promise<WeatherReport[]> {
  const service = createWeatherService({
    weather: fixtureWeather('forecast-compare'),
    geocodingAttribution: GEONAMES,
  });
  return service.reports(
    [place('geo-istanbul-en'), place('geo-paris-en'), place('geo-new-york-en')],
    { current: true, days: 1, hours: 0 },
    { units }
  );
}

export function context(
  options: {
    width?: number;
    color?: ColorLevel;
    lang?: Lang;
    unicode?: boolean;
  } = {}
): RenderContext {
  return {
    t: getMessages(options.lang ?? 'en'),
    paint: createPaint(options.color ?? 0),
    symbols: getSymbols(options.unicode ?? true),
    width: options.width ?? 80,
  };
}

/** When the air-quality fixture was saved: 08:30 on 14 December in Istanbul. */
export const AIR_AT = new Date('2026-12-14T05:30:00Z');

/**
 * Istanbul's air on 14 December 2026: moderate (EAQI 52, US AQI 119), and
 * no pollen in winter. `adjust` changes the mapped data, e.g. to add pollen.
 */
export async function airReport(
  adjust: (air: AirQuality) => AirQuality = air => air,
  lang: Lang = 'en'
): Promise<AirReport> {
  const air = adjust(toAirQuality(fixture('air-istanbul') as AirPoint));
  const service = createAirService({
    id: 'fixture',
    attribution: {
      text: 'Air quality by CAMS (Copernicus) via Open-Meteo.com',
      url: 'https://open-meteo.com/en/docs/air-quality-api',
      license: 'CC BY 4.0',
      names: ['CAMS (Copernicus)', 'Open-Meteo.com'],
    },
    airQuality: () =>
      Promise.resolve({
        air,
        freshness: { fetchedAt: AIR_AT, cached: false, stale: false },
      }),
  });
  return service.report(
    place(lang === 'tr' ? 'geo-istanbul-tr' : 'geo-istanbul-en')
  );
}

/** Spring pollen on both days: birch high, grass moderate, olive low. */
export const springPollen = (air: AirQuality): AirQuality => ({
  ...air,
  daily: air.daily.map((day, i) => ({
    ...day,
    pollen: {
      ...day.pollen,
      birch: i === 0 ? 85 : 320,
      grass: 24,
      olive: 3,
    },
  })),
});
