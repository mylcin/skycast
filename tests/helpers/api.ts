import { http as mock, HttpResponse, type JsonBodyType } from 'msw';
import {
  AIR_QUALITY_URL,
  FORECAST_URL,
  GEOCODING_URL,
} from '../../src/providers/open-meteo/index.ts';
import { fixture } from './fixtures.ts';
import { server } from './msw.ts';

export interface ApiLog {
  geocoding: URLSearchParams[];
  forecast: URLSearchParams[];
  air: URLSearchParams[];
}

/** Geocoding fixtures by query and language; anything else finds nothing. */
const PLACES: Record<string, string> = {
  'istanbul:en': 'geo-istanbul-en',
  'istanbul:tr': 'geo-istanbul-tr',
  'i̇stanbul:tr': 'geo-istanbul-tr',
  'paris:en': 'geo-paris-en',
  'paris:tr': 'geo-paris-tr',
  'paris, france:en': 'geo-paris-france-en',
  'new york:en': 'geo-new-york-en',
  'ankara:en': 'geo-ankara-tr',
  'london:en': 'geo-london-en',
  'yakutsk:en': 'geo-yakutsk-en',
  'marble bar:en': 'geo-marble-bar-en',
};

/** When the two were saved: 23 December 2026, afternoon at both. */
export const CLIMATES_AT = new Date('2026-12-23T06:15:00Z');

/** One point's forecast by whole degrees of latitude; Istanbul elsewhere. */
const FORECASTS: Record<string, string> = {
  '62': 'forecast-yakutsk-winter',
  '-21': 'forecast-marble-bar-summer',
};

/**
 * Serves saved Open-Meteo answers: one forecast per requested point, taken
 * from the compare fixture for several points.
 */
export function mockApi(): ApiLog {
  const log: ApiLog = { geocoding: [], forecast: [], air: [] };
  server.use(
    mock.get(GEOCODING_URL, ({ request }) => {
      const params = new URL(request.url).searchParams;
      log.geocoding.push(params);
      const key = `${params.get('name')?.toLowerCase()}:${params.get('language')}`;
      const name = PLACES[key];
      return HttpResponse.json(name ? fixture(name) : fixture('geo-not-found'));
    }),
    mock.get(FORECAST_URL, ({ request }) => {
      const params = new URL(request.url).searchParams;
      log.forecast.push(params);
      const points = params.get('latitude')?.split(',').length ?? 1;
      if (points === 1) {
        const latitude = String(Math.trunc(Number(params.get('latitude'))));
        return HttpResponse.json(
          fixture(FORECASTS[latitude] ?? 'forecast-istanbul')
        );
      }
      const many = fixture('forecast-compare') as JsonBodyType[];
      return HttpResponse.json(
        Array.from({ length: points }, (_, i) => many[i % many.length])
      );
    }),
    mock.get(AIR_QUALITY_URL, ({ request }) => {
      log.air.push(new URL(request.url).searchParams);
      return HttpResponse.json(fixture('air-istanbul'));
    })
  );
  return log;
}
