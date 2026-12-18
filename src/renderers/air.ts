import {
  europeanAqiLevel,
  EUROPEAN_AQI_LEVELS,
  hasPollen,
  POLLEN_KINDS,
  POLLEN_LEVELS,
  pollenLevel,
  pollenOn,
  usAqiLevel,
  US_AQI_LEVELS,
} from '../core/air.ts';
import type {
  AirDay,
  AirNow,
  AirReport,
  PollenKind,
  UnitSystem,
} from '../core/models.ts';
import type { Messages } from '../i18n/index.ts';
import { footer, header } from './common.ts';
import type { RenderContext } from './context.ts';
import { formatDay, formatNumber, formatTime } from './format.ts';
import type { JsonObject } from './json.ts';
import { renderTable, type Column } from './table.ts';
import { fitLine, joinFitting, truncate, visibleWidth } from './text.ts';

/**
 * The index people know: the US AQI with imperial units, the European one
 * otherwise. JSON has both.
 */
export interface IndexReading {
  readonly text: string;
  readonly level: string;
  /** 0 good to 5 worst. */
  readonly rank: number;
}

export function indexReading(
  value: number | null,
  units: UnitSystem,
  t: Messages
): IndexReading | null {
  if (value === null) return null;
  const shown = String(Math.round(value));
  if (units === 'imperial') {
    const level = usAqiLevel(value);
    return {
      text: t.air.usAqi(shown),
      level: t.air.usAqiLevels[level],
      rank: US_AQI_LEVELS.indexOf(level),
    };
  }
  const level = europeanAqiLevel(value);
  return {
    text: t.air.europeanAqi(shown),
    level: t.air.europeanAqiLevels[level],
    rank: EUROPEAN_AQI_LEVELS.indexOf(level),
  };
}

const primary = (now: AirNow, units: UnitSystem): number | null =>
  units === 'imperial' ? now.usAqi : now.europeanAqi;
const primaryMax = (day: AirDay, units: UnitSystem): number | null =>
  units === 'imperial' ? day.usAqiMax : day.europeanAqiMax;
const primaryMaxTime = (day: AirDay, units: UnitSystem): string | null =>
  units === 'imperial' ? day.usAqiMaxTime : day.europeanAqiMaxTime;

/** "YYYY-MM-DD" at the place. */
export function airToday(report: AirReport, now: Date): string {
  return new Date(now.getTime() + report.utcOffsetSeconds * 1000)
    .toISOString()
    .slice(0, 10);
}

const pollenName = (kind: PollenKind, t: Messages): string =>
  t.air.pollenKinds[kind].toLocaleLowerCase(t.locale);

/**
 * The line in `now`: "Air Fair · EAQI 32 · grass pollen moderate". Pollen
 * only from moderate up, the worst kind today. Null without data.
 */
export function airLine(
  report: AirReport,
  units: UnitSystem,
  ctx: RenderContext,
  today: string,
  width: number
): string | null {
  const { t, paint, symbols } = ctx;
  const reading =
    report.current && indexReading(primary(report.current, units), units, t);
  if (!reading) return null;
  // "Air quality moderate": the level as a word in a sentence, like UV's.
  const level = reading.level.toLocaleLowerCase(t.locale);
  const day = report.daily.find(entry => entry.date === today);
  const [worst] = day ? pollenOn(day) : [];
  const pollen =
    worst && POLLEN_LEVELS.indexOf(worst.level) >= 2
      ? paint.severity(
          POLLEN_LEVELS.indexOf(worst.level) - 1,
          t.air.pollenLine(
            pollenName(worst.kind, t),
            t.air.pollenLevels[worst.level]
          )
        )
      : null;
  return fitLine(
    [
      `${paint.dim(t.air.label)} ${paint.severity(reading.rank, level)}`,
      paint.dim(reading.text),
      ...(pollen ? [pollen] : []),
    ],
    paint.dim(` ${symbols.separator} `),
    width
  );
}

const micrograms = (
  label: string,
  value: number | null,
  ctx: RenderContext
): string | null =>
  value === null
    ? null
    : `${ctx.paint.dim(label)} ${formatNumber(value, 1, ctx.t, true)} ${ctx.t.units.microgram}`;

/** The `air` view: the index now, pollutants, the next two days, pollen. */
export function renderAir(
  report: AirReport,
  units: UnitSystem,
  ctx: RenderContext,
  now: Date
): string {
  const { t, paint, symbols } = ctx;
  const sep = paint.dim(` ${symbols.separator} `);
  const today = airToday(report, now);
  const body: string[] = [];

  const current = report.current;
  const reading = current && indexReading(primary(current, units), units, t);
  if (current && reading) {
    body.push(
      paint.bold(
        paint.severity(
          reading.rank,
          truncate(reading.level, ctx.width, symbols.ellipsis)
        )
      )
    );
    // Both indices: the other one dim.
    const other = indexReading(
      units === 'imperial' ? current.europeanAqi : current.usAqi,
      units === 'imperial' ? 'metric' : 'imperial',
      t
    );
    body.push(
      ...joinFitting(
        [
          reading.text,
          ...(other
            ? [
                paint.dim(
                  truncate(
                    `${other.text} ${other.level}`,
                    ctx.width,
                    symbols.ellipsis
                  )
                ),
              ]
            : []),
        ],
        sep,
        ctx.width
      )
    );
    const pollutants = [
      micrograms(t.air.pm25, current.pm25, ctx),
      micrograms(t.air.pm10, current.pm10, ctx),
      micrograms(t.air.nitrogenDioxide, current.nitrogenDioxide, ctx),
      micrograms(t.air.ozone, current.ozone, ctx),
      micrograms(t.air.dust, current.dust, ctx),
    ].filter((part): part is string => part !== null);
    body.push(...joinFitting(pollutants, sep, ctx.width));
  } else {
    const later = report.daily.some(day => primaryMax(day, units) !== null);
    body.push(paint.dim(later ? t.air.noReading : t.air.noData));
  }

  const days = report.daily;
  if (days.length > 0) {
    const label = Math.max(
      ...days.map(d => formatDay(d.date, today, t).length)
    );
    body.push('');
    for (const day of days) {
      const worst = indexReading(primaryMax(day, units), units, t);
      const time = primaryMaxTime(day, units);
      if (!worst || !time) continue;
      const band = `${paint.bold(formatDay(day.date, today, t).padEnd(label))}  ${paint.severity(worst.rank, worst.level)}`;
      // The hour of the peak where it fits, else the peak alone.
      const full = [
        band,
        paint.dim(t.air.peak(worst.text, formatTime(time, day.date))),
      ].join(sep);
      body.push(
        visibleWidth(full) <= ctx.width
          ? full
          : fitLine([band, paint.dim(t.air.peak(worst.text))], sep, ctx.width)
      );
    }

    body.push('');
    if (!hasPollen(report)) body.push(paint.dim(t.air.noPollen));
    else {
      // Kinds in the air on either day; out of season, one line says so.
      const kinds = POLLEN_KINDS.filter(kind =>
        days.some(day => {
          const grains = day.pollen[kind];
          return grains !== null && pollenLevel(kind, grains) !== 'none';
        })
      );
      const columns: Column<PollenKind>[] = [
        {
          header: t.air.pollen,
          cell: kind => paint.bold(t.air.pollenKinds[kind]),
        },
        ...days.map((day): Column<PollenKind> => ({
          header: formatDay(day.date, today, t),
          cell: kind => {
            const grains = day.pollen[kind];
            if (grains === null)
              return { text: symbols.dash, style: paint.dim };
            const level = pollenLevel(kind, grains);
            const text = t.air.pollenLevels[level];
            return level === 'none'
              ? { text, style: paint.dim }
              : {
                  text,
                  style: s =>
                    paint.severity(POLLEN_LEVELS.indexOf(level) - 1, s),
                };
          },
        })),
      ];
      body.push(
        ...(kinds.length === 0
          ? [paint.dim(t.air.pollenNone)]
          : renderTable(kinds, columns, {
              width: ctx.width,
              ellipsis: symbols.ellipsis,
              header: paint.dim,
            }))
      );
    }
  }

  return (
    [
      ...header(report, ctx, t.air.title),
      '',
      ...body,
      '',
      ...footer(report.attribution, ctx),
    ].join('\n') + '\n'
  );
}

/** One line, for `--compact`. */
export function renderAirCompact(
  report: AirReport,
  units: UnitSystem,
  ctx: RenderContext,
  now: Date
): string {
  const line = airLine(report, units, ctx, airToday(report, now), ctx.width);
  const place = report.location.name;
  return `${[
    place && ctx.paint.bold(place),
    line ?? ctx.paint.dim(ctx.t.air.noData),
  ]
    .filter(Boolean)
    .join('  ')}\n`;
}

const round = (value: number | null, digits = 1): number | null =>
  value === null ? null : Number(value.toFixed(digits));

/** Air quality as JSON: both indices with their bands, pollen by kind. */
export function airJson(report: AirReport, t: Messages): JsonObject {
  const { current } = report;
  const index = (value: number | null, us: boolean) =>
    value === null
      ? null
      : {
          value: Math.round(value),
          level: us ? usAqiLevel(value) : europeanAqiLevel(value),
          description: us
            ? t.air.usAqiLevels[usAqiLevel(value)]
            : t.air.europeanAqiLevels[europeanAqiLevel(value)],
        };
  // A day's worst hour, and when it comes.
  const peak = (value: number | null, time: string | null, us: boolean) => {
    const reading = index(value, us);
    return reading && { ...reading, time };
  };
  return {
    current: current && {
      time: current.time,
      europeanAqi: index(current.europeanAqi, false),
      usAqi: index(current.usAqi, true),
      pm25: round(current.pm25),
      pm10: round(current.pm10),
      nitrogenDioxide: round(current.nitrogenDioxide),
      ozone: round(current.ozone),
      dust: round(current.dust),
    },
    daily: report.daily.map(day => ({
      date: day.date,
      europeanAqiMax: peak(day.europeanAqiMax, day.europeanAqiMaxTime, false),
      usAqiMax: peak(day.usAqiMax, day.usAqiMaxTime, true),
      pollen: Object.fromEntries(
        POLLEN_KINDS.map(kind => {
          const grains = day.pollen[kind];
          return [
            kind,
            grains === null
              ? null
              : { grains, level: pollenLevel(kind, grains) },
          ];
        })
      ),
    })),
  };
}
