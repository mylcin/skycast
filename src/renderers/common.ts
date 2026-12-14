import { isWmoCode } from '../core/conditions.ts';
import type { Attribution, WeatherReport } from '../core/models.ts';
import type { Messages } from '../i18n/index.ts';
import type { RenderContext } from './context.ts';
import { formatCoordinates, formatDate, formatTime } from './format.ts';
import { placeTitle } from './place.ts';
import { joinFitting, truncate, visibleWidth, wrap } from './text.ts';

export function conditionText(code: number | null, t: Messages): string {
  return code !== null && isWmoCode(code)
    ? t.conditions[code]
    : t.unknownCondition;
}

/**
 * The location's "today". The data's own clock (`current.time`) can lag
 * behind: a cached answer read just after midnight still says yesterday,
 * while the first forecast day has already moved on. The later one wins.
 */
export function localToday(report: WeatherReport): string {
  const fromCurrent = report.current?.time.slice(0, 10) ?? '';
  const firstDay = report.daily[0]?.date ?? '';
  return fromCurrent > firstDay ? fromCurrent : firstDay;
}

/** Bold place name, then a dim line with region, coordinates and local time. */
export function header(
  report: Pick<WeatherReport, 'location'> & {
    readonly current: { readonly time: string } | null;
  },
  ctx: RenderContext,
  subtitle?: string
): string[] {
  const { t, paint, symbols } = ctx;
  const { location } = report;
  const title = paint.bold(
    truncate(placeTitle(location, t, symbols), ctx.width, symbols.ellipsis)
  );
  const details = [
    location.name !== null &&
    location.region &&
    location.region !== location.name
      ? location.region
      : null,
    location.name !== null
      ? formatCoordinates(location.latitude, location.longitude, t, symbols)
      : null,
    report.current
      ? `${formatDate(report.current.time.slice(0, 10), t)} ${formatTime(report.current.time)}`
      : null,
    subtitle ?? null,
  ].filter((part): part is string => part !== null);
  return [
    title,
    ...joinFitting(details, ` ${symbols.separator} `, ctx.width).map(line =>
      paint.dim(line)
    ),
  ];
}

/**
 * Data credits, required by the CC BY licence and next to the data, as
 * Open-Meteo asks: one short line naming each source once, and the licence
 * once when every source shares it. JSON has the full credits. Dim and
 * wrapped.
 */
export function footer(
  attribution: readonly Attribution[],
  ctx: RenderContext
): string[] {
  const unique = attribution.filter(
    (a, i) => attribution.findIndex(b => b.text === a.text) === i
  );
  const licenses = [...new Set(unique.map(a => a.license))];
  const [shared] = licenses;
  const parts =
    licenses.length === 1 && shared
      ? [...new Set(unique.flatMap(a => a.names)), shared]
      : unique.map(a => {
          const who = a.names.join(', ');
          return a.license ? `${who}, ${a.license}` : who;
        });
  // Lines break between sources, so "CC BY 4.0" stays whole.
  const width = Math.max(20, ctx.width);
  const [first = '', ...rest] = parts;
  return joinFitting(
    [ctx.t.dataCredit(first), ...rest],
    ` ${ctx.symbols.separator} `,
    width
  )
    .flatMap(line => (visibleWidth(line) > width ? wrap(line, width) : [line]))
    .map(line => ctx.paint.dim(line));
}
