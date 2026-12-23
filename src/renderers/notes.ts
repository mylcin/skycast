import type { AirReport, WeatherReport } from '../core/models.ts';
import {
  advisoriesFor,
  tipFor,
  type Advisory,
  type Tip,
} from '../core/tips.ts';
import type { Messages } from '../i18n/index.ts';
import { localToday } from './common.ts';
import type { RenderContext } from './context.ts';
import {
  formatDay,
  formatNumber,
  formatTemperature,
  formatTime,
} from './format.ts';
import type { Json } from './json.ts';
import type { Symbols } from './symbols.ts';
import { visibleWidth, wrap } from './text.ts';

/** Where Turkey's official warnings are: MGM's MeteoUYARI map. */
export const MGM_WARNINGS = 'mgm.gov.tr/meteouyari/turkiye.aspx';

export function describeTip(
  tip: Tip,
  report: WeatherReport,
  t: Messages,
  symbols: Symbols
): string {
  switch (tip.kind) {
    case 'umbrella':
      return tip.thisHour
        ? t.notes.umbrellaNow
        : t.notes.umbrellaFrom(formatTime(tip.from));
    case 'sunscreen':
      return t.notes.sunscreen(String(tip.uvIndex));
    case 'jacket':
      return t.notes.jacket(
        formatTemperature(tip.feelsLike, report.units, symbols)
      );
  }
}

export function describeAdvisory(
  advisory: Advisory,
  report: WeatherReport,
  t: Messages,
  symbols: Symbols
): string {
  const today = localToday(report);
  const temp = (value: number): string =>
    formatTemperature(value, report.units, symbols);
  switch (advisory.kind) {
    case 'frost':
      return t.notes.frost(
        formatDay(advisory.date, today, t),
        temp(advisory.low)
      );
    case 'ice':
      return t.notes.ice(formatDay(advisory.date, today, t));
    case 'heat':
      return t.notes.heat(
        formatDay(advisory.date, today, t),
        temp(advisory.high)
      );
    case 'dust':
      return t.notes.dust(
        `${formatNumber(advisory.dust, 0, t)} ${t.units.microgram}`
      );
  }
}

/**
 * Lines under the `now` view: each advisory that is new since the day
 * before, marked as unofficial, a link to Turkey's official warnings for
 * places there, and one tip. Empty when there is nothing to say.
 */
export function renderNotes(
  report: WeatherReport,
  ctx: RenderContext,
  air?: AirReport | null
): string[] {
  const { t, paint, symbols } = ctx;
  const width = Math.max(20, ctx.width);
  const lines: string[] = [];
  const advisories = advisoriesFor(report, air).filter(a => !a.repeated);
  for (const advisory of advisories) {
    const text = `! ${describeAdvisory(advisory, report, t, symbols)}`;
    const label = `(${t.notes.unofficial})`;
    // The label always shows: on the same line when it fits.
    if (visibleWidth(`${text} ${label}`) <= width)
      lines.push(`${paint.warn(text)} ${paint.dim(label)}`);
    else
      lines.push(
        ...wrap(text, width).map(line => paint.warn(line)),
        ...wrap(label, width - 2).map(line => paint.dim(`  ${line}`))
      );
  }
  if (advisories.length > 0 && report.location.countryCode === 'TR')
    lines.push(
      ...wrap(t.notes.officialWarnings(MGM_WARNINGS), width - 2).map(line =>
        paint.dim(`  ${line}`)
      )
    );
  const tip = tipFor(report);
  if (tip) lines.push(...wrap(describeTip(tip, report, t, symbols), width));
  return lines;
}

/** Tips and advisories for `now --json`, each with its sentence. */
export function notesJson(
  report: WeatherReport,
  t: Messages,
  symbols: Symbols,
  air?: AirReport | null
): { tips: Json[]; advisories: Json[] } {
  const tip = tipFor(report);
  return {
    tips: tip
      ? [{ ...tip, description: describeTip(tip, report, t, symbols) }]
      : [],
    advisories: advisoriesFor(report, air).map(advisory => ({
      ...advisory,
      official: false,
      description: describeAdvisory(advisory, report, t, symbols),
    })),
  };
}
