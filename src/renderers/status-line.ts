import { conditionGroup } from '../core/conditions.ts';
import type { WeatherReport } from '../core/models.ts';
import { moonAge, moonPhase, type MoonPhase } from '../core/moon.ts';
import { localClock, sunTimesOn } from '../core/sun.ts';
import { conditionText, localToday } from './common.ts';
import type { RenderContext } from './context.ts';
import {
  compassPoint,
  formatCoordinates,
  formatPercent,
  formatPrecipitation,
  formatPressure,
  formatSpeed,
  formatTemperature,
  formatTime,
  windArrow,
} from './format.ts';

/**
 * One line for status bars (tmux, Waybar, polybar, starship), written with
 * wttr.in's `%` codes and presets so a line people already have moves over
 * unchanged. See https://github.com/chubin/wttr.in#one-line-output.
 */

/** The codes skycast fills in, in wttr.in's order. */
export const STATUS_CODES = [
  'c',
  'C',
  'x',
  'h',
  't',
  'f',
  'H',
  'L',
  'w',
  'l',
  'm',
  'M',
  'p',
  'P',
  'e',
  'u',
  'D',
  'S',
  'z',
  's',
  'd',
  'T',
  'Z',
] as const;

export type StatusCode = (typeof STATUS_CODES)[number];

/** A decoration that only makes sense with Unicode: wttr.in's 🌡️ and 🌬️. */
export type StatusLabel = 'temperature' | 'wind';

export type StatusPart =
  | { readonly text: string }
  | { readonly code: StatusCode }
  | { readonly label: StatusLabel };

export type StatusFormat = readonly StatusPart[];

/** Thrown by parseStatusFormat; the CLI turns it into a usage error. */
export class StatusFormatError extends Error {
  /** The character after `%`; empty for a `%` at the end. */
  readonly code: string;

  constructor(code: string) {
    super(`unknown format code: %${code}`);
    this.name = 'StatusFormatError';
    this.code = code;
  }
}

const isCode = (code: string): code is StatusCode =>
  (STATUS_CODES as readonly string[]).includes(code);

const text = (value: string): StatusPart => ({ text: value });
const code = (value: StatusCode): StatusPart => ({ code: value });
const label = (value: StatusLabel): StatusPart => ({ label: value });

/** wttr.in's presets: `1` is "%c %t", `3` adds the place, 2 and 4 the wind. */
const PRESETS: Readonly<Record<string, StatusFormat>> = {
  '1': [code('c'), text(' '), code('t')],
  '2': [
    code('c'),
    text(' '),
    label('temperature'),
    code('t'),
    text(' '),
    label('wind'),
    code('w'),
  ],
  '3': [code('l'), text(': '), code('c'), text(' '), code('t')],
  '4': [
    code('l'),
    text(': '),
    code('c'),
    text(' '),
    label('temperature'),
    code('t'),
    text(' '),
    label('wind'),
    code('w'),
  ],
};

/**
 * Reads a format: a preset from 1 to 4, or text with `%` codes. `%%` is a
 * percent sign. A trailing `\n`, which wttr.in examples end with, is dropped:
 * the line always ends with exactly one newline.
 * @throws StatusFormatError for a code skycast doesn't know.
 */
export function parseStatusFormat(spec: string): StatusFormat {
  // Own keys only: "valueOf" or "__proto__" is text, not Object's own member.
  const name = spec.trim();
  const preset = Object.hasOwn(PRESETS, name) ? PRESETS[name] : undefined;
  if (preset) return preset;
  const source = spec.endsWith('\\n') ? spec.slice(0, -2) : spec;
  const parts: StatusPart[] = [];
  let literal = '';
  for (let i = 0; i < source.length; i++) {
    const char = source.charAt(i);
    if (char !== '%') {
      literal += char;
      continue;
    }
    const next = source[++i] ?? '';
    if (next === '%') {
      literal += '%';
      continue;
    }
    if (!isCode(next)) throw new StatusFormatError(next);
    if (literal) parts.push(text(literal));
    literal = '';
    parts.push(code(next));
  }
  if (literal) parts.push(text(literal));
  return parts;
}

/** Emoji by WMO code, like wttr.in's; night has a moon instead of a sun. */
function conditionEmoji(weatherCode: number | null, isDay: boolean): string {
  const group = conditionGroup(weatherCode);
  const showers = weatherCode === 80 || weatherCode === 81;
  switch (group) {
    case 'clear':
      if (!isDay) return '🌙';
      return weatherCode === 0 ? '☀️' : '🌤️';
    case 'partly-cloudy':
      return isDay ? '⛅' : '☁️';
    case 'cloudy':
      return '☁️';
    case 'fog':
      return '🌫️';
    case 'drizzle':
      return isDay ? '🌦️' : '🌧️';
    case 'rain':
      return showers && isDay ? '🌦️' : '🌧️';
    case 'heavy-rain':
    case 'freezing-rain':
      return '🌧️';
    case 'snow':
      return '🌨️';
    case 'heavy-snow':
      return '❄️';
    case 'thunderstorm':
      return '⛈️';
    case 'unknown':
      return '✨';
  }
}

/** wttr.in's plain-text marks: o sun, m cloud, / rain, * snow, ! storm. */
function conditionMark(weatherCode: number | null): string {
  switch (conditionGroup(weatherCode)) {
    case 'clear':
      return 'o';
    case 'partly-cloudy':
      return 'm';
    case 'cloudy':
      return 'mmm';
    case 'fog':
      return '=';
    case 'drizzle':
      return '/';
    case 'rain':
      return '//';
    case 'heavy-rain':
      return '///';
    case 'freezing-rain':
      return 'x';
    case 'snow':
      return '*';
    case 'heavy-snow':
      return '**';
    case 'thunderstorm':
      return '!/';
    case 'unknown':
      return '?';
  }
}

/** wttr.in's moon glyphs, from new moon on (northern-hemisphere view). */
const MOON_EMOJI: Readonly<Record<MoonPhase, string>> = {
  new: '🌑',
  'waxing-crescent': '🌒',
  'first-quarter': '🌓',
  'waxing-gibbous': '🌔',
  full: '🌕',
  'waning-gibbous': '🌖',
  'last-quarter': '🌗',
  'waning-crescent': '🌘',
};

/** Short astronomical names where there is no emoji. */
const MOON_MARK: Readonly<Record<MoonPhase, string>> = {
  new: 'NM',
  'waxing-crescent': 'WXC',
  'first-quarter': 'FQ',
  'waxing-gibbous': 'WXG',
  full: 'FM',
  'waning-gibbous': 'WNG',
  'last-quarter': 'LQ',
  'waning-crescent': 'WNC',
};

const LABELS: Readonly<Record<StatusLabel, string>> = {
  temperature: '🌡️',
  wind: '🌬️',
};

/** The time at the place, "14:05"; the data's own clock without a timezone. */
function localTime(report: WeatherReport, now: Date): string | null {
  const timeZone = report.location.timezone ?? report.timezone;
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(now);
  } catch {
    return report.current ? formatTime(report.current.time) : null;
  }
}

/** Formats a value the API may leave out. */
const known = (
  value: number | null | undefined,
  format: (value: number) => string
): string | null =>
  value === null || value === undefined ? null : format(value);

/** The line for a report, without the newline. Missing data shows as a dash. */
export function renderStatusLine(
  format: StatusFormat,
  report: WeatherReport,
  ctx: RenderContext,
  now: Date
): string {
  const { t, paint, symbols } = ctx;
  const { unicode } = symbols;
  const { current, units, location } = report;
  const today = report.daily.find(day => day.date === localToday(report));
  const temperature = (value: number | undefined): string | null =>
    value === undefined
      ? null
      : paint.temperature(
          value,
          units,
          formatTemperature(value, units, symbols, true)
        );

  // Dawn, solar noon and dusk aren't in the forecast; they are computed.
  const date = today?.date ?? localToday(report);
  const twilight = (which: 'dawn' | 'solarNoon' | 'dusk'): string | null => {
    const at = sunTimesOn(date, location, report.utcOffsetSeconds)[which];
    return at === null ? null : localClock(at, report.utcOffsetSeconds);
  };

  const fill = (value: StatusCode): string | null => {
    switch (value) {
      case 'c':
        return current
          ? unicode
            ? conditionEmoji(current.weatherCode, current.isDay)
            : conditionMark(current.weatherCode)
          : null;
      case 'C':
        return current ? conditionText(current.weatherCode, t) : null;
      case 'x':
        return current ? conditionMark(current.weatherCode) : null;
      case 'h':
        return current ? formatPercent(current.humidity, t) : null;
      case 't':
        return temperature(current?.temperature);
      case 'f':
        return temperature(current?.feelsLike);
      case 'H':
        return temperature(today?.temperatureMax);
      case 'L':
        return temperature(today?.temperatureMin);
      case 'w': {
        if (!current) return null;
        const speed = formatSpeed(current.windSpeed, units, t);
        if (current.windDirection === null) return speed;
        // The arrow, or the compass point where there are no arrows.
        const arrow = windArrow(current.windDirection, symbols);
        return arrow
          ? `${arrow}${speed}`
          : `${speed} ${compassPoint(current.windDirection, t)}`;
      }
      case 'l':
        return (
          location.name ??
          formatCoordinates(location.latitude, location.longitude, t, symbols)
        );
      case 'm':
        return known(
          today?.moon?.phase,
          phase => (unicode ? MOON_EMOJI : MOON_MARK)[moonPhase(phase)]
        );
      case 'M':
        return known(today?.moon?.phase, phase => String(moonAge(phase)));
      case 'e':
        return temperature(current?.dewPoint ?? undefined);
      case 'p':
        return known(current?.precipitation, value =>
          formatPrecipitation(value, units, t)
        );
      case 'P':
        return known(current?.pressure, value =>
          formatPressure(value, units, t)
        );
      case 'u':
        return known(current?.uvIndex, value => String(Math.round(value)));
      case 'D':
        return twilight('dawn');
      case 'S':
        return today?.sunrise ? formatTime(today.sunrise, today.date) : null;
      case 'z':
        return twilight('solarNoon');
      case 's':
        return today?.sunset ? formatTime(today.sunset, today.date) : null;
      case 'd':
        return twilight('dusk');
      case 'T':
        return localTime(report, now);
      case 'Z':
        return location.timezone ?? report.timezone;
    }
  };

  return format
    .map(part => {
      if ('text' in part) return part.text;
      if ('label' in part) return unicode ? LABELS[part.label] : '';
      return fill(part.code) ?? symbols.dash;
    })
    .join('');
}
