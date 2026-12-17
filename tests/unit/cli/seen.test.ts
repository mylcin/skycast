import { describe, expect, it } from 'vitest';
import { isNewWeather } from '../../../src/cli/seen.ts';
import type { WeatherReport } from '../../../src/core/models.ts';
import {
  type Cache,
  type CacheEntry,
  createMemoryCache,
} from '../../../src/infra/cache.ts';
import { istanbulReport, place } from '../../helpers/reports.ts';

const AT = new Date('2026-12-16T09:00:00Z');

/** The report with its current hour at `time` and the weather `code`. */
async function shown(
  time: string,
  code: number,
  base?: WeatherReport
): Promise<WeatherReport> {
  const report = base ?? (await istanbulReport());
  if (!report.current) throw new Error('no current conditions');
  return {
    ...report,
    current: { ...report.current, time, weatherCode: code },
  };
}

describe('isNewWeather', () => {
  it('is new the first time, then only on a new day or another kind of weather', async () => {
    const cache = createMemoryCache();
    const rain = await shown('2026-12-16T09:00', 61);
    expect(await isNewWeather(cache, rain, AT)).toBe(true);
    expect(await isNewWeather(cache, rain, AT)).toBe(false);
    // Later the same day, harder rain of the same kind: nothing new.
    expect(
      await isNewWeather(cache, await shown('2026-12-16T15:00', 63), AT)
    ).toBe(false);
    // The rain stops: new.
    expect(
      await isNewWeather(cache, await shown('2026-12-16T16:00', 3), AT)
    ).toBe(true);
    // The next morning, the same overcast sky: a new day.
    expect(
      await isNewWeather(cache, await shown('2026-12-17T08:00', 3), AT)
    ).toBe(true);
  });

  it('takes night falling as no news', async () => {
    const cache = createMemoryCache();
    const day = await shown('2026-12-16T12:00', 0);
    await isNewWeather(cache, day, AT);
    if (!day.current) throw new Error('no current conditions');
    const night = { ...day, current: { ...day.current, isDay: false } };
    expect(await isNewWeather(cache, night, AT)).toBe(false);
  });

  it('remembers each place apart', async () => {
    const cache = createMemoryCache();
    const istanbul = await shown('2026-12-16T09:00', 61);
    const paris = { ...istanbul, location: place('geo-paris-en') };
    expect(await isNewWeather(cache, istanbul, AT)).toBe(true);
    expect(await isNewWeather(cache, paris, AT)).toBe(true);
    expect(await isNewWeather(cache, istanbul, AT)).toBe(false);
    expect(await isNewWeather(cache, paris, AT)).toBe(false);
  });

  it('takes a report without current conditions as new, and keeps nothing', async () => {
    const cache = createMemoryCache();
    const report = { ...(await istanbulReport()), current: null };
    expect(await isNewWeather(cache, report, AT)).toBe(true);
    expect(await isNewWeather(cache, report, AT)).toBe(true);
    expect(
      await isNewWeather(cache, await shown('2026-12-16T09:00', 61), AT)
    ).toBe(true);
  });

  it('counts as new what it can’t read or remember', async () => {
    const rain = await shown('2026-12-16T09:00', 61);
    const broken: Cache = {
      get: () => Promise.reject(new Error('unreadable')),
      set: () => Promise.reject(new Error('read-only')),
      clear: () => Promise.resolve(0),
    };
    expect(await isNewWeather(broken, rain, AT)).toBe(true);
    expect(await isNewWeather(broken, rain, AT)).toBe(true);
    // Whatever another version left under the key.
    for (const data of [null, 'rain', 42, { date: 1 }]) {
      const cache = createMemoryCache();
      const set = cache.set.bind(cache);
      let key = '';
      await isNewWeather(
        {
          ...cache,
          set: (k: string, entry: CacheEntry) => ((key = k), set(k, entry)),
        },
        rain,
        AT
      );
      await cache.set(key, { storedAt: AT.getTime(), data });
      expect(await isNewWeather(cache, rain, AT)).toBe(true);
    }
  });
});
