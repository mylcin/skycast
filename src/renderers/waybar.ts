import { conditionGroup, type ConditionGroup } from '../core/conditions.ts';
import type { AirReport, WeatherReport } from '../core/models.ts';
import type { RenderContext } from './context.ts';
import { renderCurrent } from './current.ts';
import { createPaint } from './paint.ts';
import {
  parseStatusFormat,
  renderStatusLine,
  type StatusFormat,
} from './status-line.ts';

/**
 * The JSON a Waybar custom module reads with `"return-type": "json"`:
 * https://github.com/Alexays/Waybar/wiki/Module:-Custom
 */
export interface WaybarModule {
  /** The bar text, from --format; `%c %t` by default. */
  readonly text: string;
  /** The `now` view without the picture and the credits. */
  readonly tooltip: string;
  /** For CSS: the kind of weather, `night`, and `stale` for offline data. */
  readonly class: readonly string[];
  /** For `format-icons`: the condition, with `-night` after dark. */
  readonly alt: string;
}

const DEFAULT_FORMAT: StatusFormat = parseStatusFormat('1');

/** Narrow enough for a tooltip, and below the width that adds the picture. */
const TOOLTIP_WIDTH = 55;

/** Few classes to style: rain covers drizzle and freezing rain. */
const KINDS: Readonly<Record<ConditionGroup, string>> = {
  clear: 'clear',
  'partly-cloudy': 'partly-cloudy',
  cloudy: 'cloudy',
  fog: 'fog',
  drizzle: 'rain',
  rain: 'rain',
  'heavy-rain': 'rain',
  'freezing-rain': 'rain',
  snow: 'snow',
  'heavy-snow': 'snow',
  thunderstorm: 'storm',
  unknown: 'unknown',
};

/** Waybar reads text and tooltip as Pango markup: "&" would break it. */
const escapeMarkup = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function waybarModule(
  report: WeatherReport,
  ctx: RenderContext,
  now: Date,
  format: StatusFormat = DEFAULT_FORMAT,
  air?: AirReport | null
): WaybarModule {
  // A bar is not a terminal: no colour codes, whatever FORCE_COLOR says.
  const plain: RenderContext = { ...ctx, paint: createPaint(0) };
  const text = renderStatusLine(format, report, plain, now);
  const tooltip = report.current
    ? renderCurrent(
        report,
        { ...plain, width: TOOLTIP_WIDTH },
        { credits: false, notes: false, air }
      ).trimEnd()
    : '';
  const group = conditionGroup(report.current?.weatherCode ?? null);
  const night = report.current ? !report.current.isDay : false;
  return {
    text: escapeMarkup(text),
    tooltip: escapeMarkup(tooltip),
    class: [
      KINDS[group],
      ...(night ? ['night'] : []),
      ...(report.freshness.stale ? ['stale'] : []),
    ],
    alt: night ? `${group}-night` : group,
  };
}

/** One line of JSON, as Waybar expects on each run. */
export function renderWaybar(
  report: WeatherReport,
  ctx: RenderContext,
  now: Date,
  format?: StatusFormat,
  air?: AirReport | null
): string {
  return `${JSON.stringify(waybarModule(report, ctx, now, format, air))}\n`;
}
