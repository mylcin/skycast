/**
 * A place for people who haven't named one: the city their system time
 * zone is named after ("Europe/Istanbul" → "Istanbul"). Nothing leaves the
 * machine but the usual place search: no IP lookup, no location service.
 */

/** Areas of the time zone database whose zones are named after a place. */
const AREAS = new Set([
  'Africa',
  'America',
  'Asia',
  'Atlantic',
  'Australia',
  'Europe',
  'Indian',
  'Pacific',
]);

/**
 * Old names that Intl still reports for some zones (ICU keeps them),
 * mapped to the names a place search knows best.
 */
const RENAMED = new Map([
  ['Calcutta', 'Kolkata'],
  ['Saigon', 'Ho Chi Minh City'],
  ['Kiev', 'Kyiv'],
  ['Katmandu', 'Kathmandu'],
  ['Rangoon', 'Yangon'],
  ['Godthab', 'Nuuk'],
  ['Faeroe', 'Tórshavn'],
]);

/**
 * The zone's name as Intl knows it: "US/Eastern" is "America/New_York".
 * Null for a zone Intl doesn't know.
 */
export function canonicalZone(zone: string): string | null {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: zone.trim(),
    }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

/**
 * The place a time zone is named after, as a search would find it: the
 * last part of the name, with spaces for underscores. Null for zones that
 * name no place, such as "UTC" or "Etc/GMT-3", and for unknown ones.
 */
export function timeZonePlace(zone: string): string | null {
  const parts = (canonicalZone(zone) ?? '').split('/');
  const [area] = parts;
  const last = parts.at(-1);
  if (parts.length < 2 || !area || !AREAS.has(area) || !last) return null;
  return RENAMED.get(last) ?? last.replaceAll('_', ' ');
}

/** Minutes ahead of UTC in a time zone at a moment; null for an unknown zone. */
export function utcOffsetMinutes(zone: string, at: Date): number | null {
  let text: string;
  try {
    text = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      timeZoneName: 'longOffset',
    }).format(at);
  } catch {
    return null;
  }
  // "12/16/2026, GMT+05:30"; plain "GMT" is UTC itself.
  const [, sign, hours = '0', minutes = '0'] =
    /GMT([+-])(\d{2}):(\d{2})$/.exec(text) ?? [];
  const total = Number(hours) * 60 + Number(minutes);
  return sign === '-' ? -total : total;
}

/** Whether two time zones keep the same clock at a moment. */
export function sameUtcOffset(a: string, b: string, at: Date): boolean {
  const offset = utcOffsetMinutes(a, at);
  return offset !== null && offset === utcOffsetMinutes(b, at);
}
