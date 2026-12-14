import type { AirQualityProvider } from '../providers/types.ts';
import type { AirReport, Location } from './models.ts';

export interface AirService {
  report(location: Location, signal?: AbortSignal): Promise<AirReport>;
}

export function createAirService(provider: AirQualityProvider): AirService {
  return {
    async report(location, signal) {
      const { air, freshness } = await provider.airQuality(location, signal);
      return {
        ...air,
        location: {
          ...location,
          timezone: location.timezone ?? air.timezone,
        },
        freshness,
        attribution: [provider.attribution],
      };
    },
  };
}
