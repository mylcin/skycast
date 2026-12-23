import { daylightChange, sinceYesterday } from '../core/changes.ts';
import { isSnow } from '../core/conditions.ts';
import type { AirReport, Attribution, WeatherReport } from '../core/models.ts';
import type { Messages } from '../i18n/index.ts';
import { moonIllumination, moonPhase } from '../core/moon.ts';
import { airLine } from './air.ts';
import {
  ART_WIDTH,
  drawPicture,
  pictureFor,
  type PictureName,
} from './ascii-art.ts';
import { renderChanges } from './changes.ts';
import { conditionText, footer, header, localToday } from './common.ts';
import type { RenderContext } from './context.ts';
import {
  formatPercent,
  formatPrecipitation,
  formatTemperature,
  formatTime,
  formatWind,
  uvLevel,
} from './format.ts';
import { renderNotes } from './notes.ts';
import { placeShort } from './place.ts';
import {
  fitLine,
  joinFitting,
  sideBySide,
  truncate,
  visibleWidth,
} from './text.ts';

/** "+1m 12s" or "-36s": daylight gained or lost. */
function signedDuration(seconds: number, t: Messages): string {
  const total = Math.round(Math.abs(seconds));
  return t.weather.durationChange(
    seconds < 0 ? '-' : '+',
    Math.floor(total / 60),
    total % 60
  );
}

/** Below this width the picture is left out. */
const PICTURE_MIN_WIDTH = 56;

/**
 * The sky picture (sky.ts) beside the readings, where the terminal has
 * the colours and the room for it; narrower views keep the ASCII picture.
 */
export const SKY_PICTURE = { width: 30, height: 8, gap: 3 } as const;
export const SKY_MIN_WIDTH = SKY_PICTURE.width + SKY_PICTURE.gap + 40;

/** Whether a terminal has what the sky needs: 256 colours and Unicode. */
export const hasSkyColours = (ctx: RenderContext): boolean =>
  ctx.paint.level >= 2 && ctx.symbols.unicode;

/** Whether the `now` view shows the sky: the colours, and the room. */
export const canShowSky = (ctx: RenderContext): boolean =>
  hasSkyColours(ctx) && ctx.width >= SKY_MIN_WIDTH;

export interface CurrentOptions {
  /** Leave out the data credits when another view follows with them. */
  readonly credits?: boolean;
  /** Air quality for a line under the details; null or absent leaves it out. */
  readonly air?: AirReport | null | undefined;
  /** Tips and unofficial advisories under the view; on by default. */
  readonly notes?: boolean;
  /**
   * The sky picture's lines (sky.ts), SKY_PICTURE.width columns each, to
   * show instead of the ASCII picture. Used only where canShowSky is true.
   */
  readonly sky?: readonly string[] | null | undefined;
  /** The picture beside the readings; on by default. */
  readonly picture?: boolean;
}

/** The `now` view: picture, conditions, today's range and sun times. */
export function renderCurrent(
  report: WeatherReport,
  ctx: RenderContext,
  options: CurrentOptions = {}
): string {
  return currentView(report, ctx, options).text;
}

export interface CurrentView {
  readonly text: string;
  /** Lines in `text`, which ends with a newline. */
  readonly height: number;
  /** The picture and the line it starts on; null when there is none. */
  readonly picture: {
    readonly name: PictureName;
    readonly row: number;
    /** The sky picture, or the 13 × 5 ASCII one. */
    readonly kind: 'sky' | 'ascii';
  } | null;
}

/** The `now` view and where its picture is, for `now --animate`. */
export function currentView(
  report: WeatherReport,
  ctx: RenderContext,
  options: CurrentOptions = {}
): CurrentView {
  const { t, paint, symbols } = ctx;
  const current = report.current;
  if (!current) return { text: '', height: 0, picture: null };
  const units = report.units;
  const temp = (value: number, unit = false): string =>
    paint.temperature(
      value,
      units,
      formatTemperature(value, units, symbols, unit)
    );
  const sep = paint.dim(` ${symbols.separator} `);

  const withPicture =
    options.picture !== false && ctx.width >= PICTURE_MIN_WIDTH;
  const sky =
    withPicture && options.sky && canShowSky(ctx) ? options.sky : null;
  const room = sky
    ? ctx.width - SKY_PICTURE.width - SKY_PICTURE.gap
    : withPicture
      ? ctx.width - ART_WIDTH - 2
      : ctx.width;
  const fit = (parts: string[]): string[] => joinFitting(parts, sep, room);
  /** Adds a nice-to-have part to the last line only if it fits there. */
  const extra = (lines: string[], part: string | null): string[] => {
    const last = lines.at(-1);
    if (part === null || last === undefined) return lines;
    return visibleWidth(last + sep + part) <= room
      ? [...lines.slice(0, -1), last + sep + part]
      : lines;
  };

  const details: string[] = [
    paint.bold(
      truncate(conditionText(current.weatherCode, t), room, symbols.ellipsis)
    ),
    ...joinFitting(
      [
        paint.bold(temp(current.temperature, true)),
        paint.dim(
          t.weather.feelsLike(
            formatTemperature(current.feelsLike, units, symbols)
          )
        ),
      ],
      '  ',
      room
    ),
  ];

  const wind = formatWind(
    current.windSpeed,
    current.windDirection,
    units,
    t,
    symbols
  );
  const gusts =
    current.windGusts !== null && current.windGusts > current.windSpeed
      ? paint.dim(
          t.weather.gusts(
            formatWind(current.windGusts, null, units, t, symbols)
          )
        )
      : '';
  details.push(
    ...fit([`${paint.dim(t.weather.wind)} ${wind}`, ...(gusts ? [gusts] : [])])
  );

  const extras = [
    `${paint.dim(t.weather.humidity)} ${formatPercent(current.humidity, t)}`,
  ];
  // UV 0 at night is noise.
  if (current.uvIndex !== null && (current.isDay || current.uvIndex >= 0.5)) {
    // Classify the number people see: 5.6 shows as 6, which is "high".
    const uv = Math.round(current.uvIndex);
    const level = uvLevel(uv);
    extras.push(
      `${paint.dim(t.weather.uv)} ${paint.uv(level, `${uv} ${t.uv[level]}`)}`
    );
  }
  details.push(...fit(extras));
  // CAMS is credited when its line is shown.
  let airCredits: readonly Attribution[] = [];
  if (options.air) {
    const line = airLine(options.air, units, ctx, localToday(report), room);
    if (line) {
      details.push(line);
      airCredits = options.air.attribution;
    }
  }

  const next = renderChanges(report, ctx, room);
  const today = report.daily.find(day => day.date === localToday(report));
  if (!today) details.push(...next);
  if (today) {
    const range = [
      t.weather.todayRange(
        temp(today.temperatureMin),
        temp(today.temperatureMax)
      ),
    ];
    if (
      today.precipitationProbability !== null &&
      today.precipitationProbability > 0
    ) {
      const chance = (value: string): string =>
        isSnow(today.weatherCode)
          ? t.weather.chanceOfSnow(value)
          : t.weather.chanceOfRain(value);
      const amount =
        today.precipitationSum !== null && today.precipitationSum > 0
          ? ` (${formatPrecipitation(today.precipitationSum, units, t)})`
          : '';
      range.push(
        paint.rain(
          today.precipitationProbability,
          chance(formatPercent(today.precipitationProbability, t)) + amount
        )
      );
    }
    const difference = sinceYesterday(report, units);
    const degrees = `${Math.abs(difference ?? 0)}${symbols.degree}`;
    const yesterday =
      difference === null
        ? null
        : paint.dim(
            difference > 0
              ? t.weather.warmerThanYesterday(degrees)
              : t.weather.colderThanYesterday(degrees)
          );
    details.push(...extra(fit(range), yesterday), ...next);

    if (today.sunrise && today.sunset) {
      const sun = fit([
        `${paint.dim(t.weather.sunrise)} ${formatTime(today.sunrise, today.date)}`,
        `${paint.dim(t.weather.sunset)} ${formatTime(today.sunset, today.date)}`,
      ]);
      let daylight: string | null = null;
      if (today.daylightSeconds !== null) {
        const minutes = Math.round(today.daylightSeconds / 60);
        const gained = daylightChange(report);
        daylight =
          `${paint.dim(t.weather.daylight)} ${t.weather.duration(Math.floor(minutes / 60), minutes % 60)}` +
          (gained === null || Math.round(gained) === 0
            ? ''
            : paint.dim(` (${signedDuration(gained, t)})`));
      }
      details.push(...extra(sun, daylight));
    } else if (today.daylightSeconds !== null) {
      details.push(
        today.daylightSeconds > 0 ? t.weather.midnightSun : t.weather.polarNight
      );
    }

    if (today.moon) {
      const lit = Math.round(moonIllumination(today.moon.phase) * 100);
      details.push(
        fitLine(
          [
            `${paint.dim(t.weather.moon)} ${t.moonPhases[moonPhase(today.moon.phase)]}`,
            paint.dim(t.weather.moonLit(formatPercent(lit, t))),
          ],
          sep,
          room
        )
      );
    }
  }

  const name = pictureFor(current.weatherCode, current.isDay);
  const body = sky
    ? sideBySide(sky, details, SKY_PICTURE.width, SKY_PICTURE.gap)
    : withPicture
      ? sideBySide(drawPicture(name, paint), details, ART_WIDTH, 2)
      : details;

  const notes =
    options.notes === false ? [] : renderNotes(report, ctx, options.air);
  const top = [...header(report, ctx), ''];
  const lines = [
    ...top,
    ...body,
    ...(notes.length > 0 ? ['', ...notes] : []),
    ...(options.credits === false
      ? []
      : ['', ...footer([...report.attribution, ...airCredits], ctx)]),
  ];
  return {
    text: `${lines.join('\n')}\n`,
    height: lines.length,
    picture: withPicture
      ? { name, row: top.length, kind: sky ? 'sky' : 'ascii' }
      : null,
  };
}

/** One line per place, for `--compact` and status bars. */
export function renderCurrentCompact(
  report: WeatherReport,
  ctx: RenderContext
): string {
  const { t, paint, symbols } = ctx;
  const current = report.current;
  if (!current) return '';
  const units = report.units;
  return (
    fitLine(
      [
        // The place gives way before the temperature does.
        paint.bold(
          truncate(
            placeShort(report.location, t, symbols),
            Math.max(8, ctx.width - 8),
            symbols.ellipsis
          )
        ),
        paint.temperature(
          current.temperature,
          units,
          formatTemperature(current.temperature, units, symbols, true)
        ),
        conditionText(current.weatherCode, t),
        formatWind(current.windSpeed, current.windDirection, units, t, symbols),
        formatPercent(current.humidity, t),
      ],
      '  ',
      ctx.width,
      2
    ) + '\n'
  );
}
