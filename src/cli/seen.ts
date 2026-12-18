import { createHash } from 'node:crypto';
import { conditionGroup } from '../core/conditions.ts';
import type { WeatherReport } from '../core/models.ts';
import type { Cache } from '../infra/cache.ts';

/** What was last shown for a place: its local date and kind of weather. */
interface Shown {
  readonly date: string;
  readonly condition: string;
}

/**
 * Whether the weather in `report` is new to whoever runs skycast: the
 * place's first showing on its own calendar day, or another kind of
 * weather (rain, snow, clearing) than last time. Night falling is no news,
 * so the condition group is compared, not the picture. Remembers what it
 * was asked about. Without a cache to read or write, everything is new.
 */
export async function isNewWeather(
  cache: Cache,
  report: WeatherReport,
  now: Date
): Promise<boolean> {
  const { current, location } = report;
  if (!current) return true;
  const shown: Shown = {
    date: current.time.slice(0, 10),
    condition: conditionGroup(current.weatherCode),
  };
  // Within a kilometre or so it is the same place.
  const place = `${location.latitude.toFixed(2)},${location.longitude.toFixed(2)}`;
  const key = createHash('sha256').update(`seen:${place}`).digest('hex');
  const entry = await cache.get(key).catch(() => null);
  const last = entry?.data as Partial<Shown> | null | undefined;
  if (last?.date === shown.date && last.condition === shown.condition)
    return false;
  await cache
    .set(key, { storedAt: now.getTime(), data: shown })
    .catch(() => undefined);
  return true;
}
