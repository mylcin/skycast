import type { HttpClient } from '../../infra/http.ts';
import type {
  AirQualityProvider,
  GeocodingProvider,
  WeatherProvider,
} from '../types.ts';
import { AIR_QUALITY_URL, createOpenMeteoAirQuality } from './air-quality.ts';
import { createOpenMeteoWeather, FORECAST_URL } from './forecast.ts';
import { createOpenMeteoGeocoder, GEOCODING_URL } from './geocoding.ts';

export interface OpenMeteoOptions {
  readonly http: HttpClient;
  /** Point at a self-hosted Open-Meteo instance, or a test server. */
  readonly forecastUrl?: string;
  readonly geocodingUrl?: string;
  readonly airQualityUrl?: string;
  readonly now?: () => Date;
}

export function createOpenMeteo({
  http,
  forecastUrl = FORECAST_URL,
  geocodingUrl = GEOCODING_URL,
  airQualityUrl = AIR_QUALITY_URL,
  now,
}: OpenMeteoOptions): {
  weather: WeatherProvider;
  geocoding: GeocodingProvider;
  air: AirQualityProvider;
} {
  return {
    weather: createOpenMeteoWeather({
      http,
      url: forecastUrl,
      ...(now && { now }),
    }),
    geocoding: createOpenMeteoGeocoder({ http, url: geocodingUrl }),
    air: createOpenMeteoAirQuality({
      http,
      url: airQualityUrl,
      ...(now && { now }),
    }),
  };
}

export { AIR_QUALITY_URL, FORECAST_URL, GEOCODING_URL };
