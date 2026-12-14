import { conditionGroup, type ConditionGroup } from '../core/conditions.ts';
import type { WeatherReport } from '../core/models.ts';
import { animatePicture, isFlash } from './animation.ts';
import {
  ART_WIDTH,
  paintCells,
  rawPicture,
  type Picture,
} from './ascii-art.ts';
import { conditionText, footer } from './common.ts';
import type { RenderContext } from './context.ts';
import {
  formatPercent,
  formatTemperature,
  formatTime,
  formatWind,
} from './format.ts';
import { placeShort } from './place.ts';
import { fitLine, truncate, visibleWidth } from './text.ts';

/**
 * `skycast live`: a sky as wide as the terminal with the weather moving in
 * it, over a small panel of readings. Pure, like animation.ts: the same
 * size, frame and seed always draw the same, so frames are snapshot tested.
 */

export interface SceneOptions {
  readonly width: number;
  readonly height: number;
  readonly frame: number;
  readonly seed: number;
  readonly code: number | null;
  readonly isDay: boolean;
  /** Columns a drop drifts for each row it falls; positive is rightwards. */
  readonly lean: number;
}

interface Grid {
  readonly width: number;
  readonly height: number;
  readonly chars: string[][];
  readonly roles: string[][];
}

function grid(width: number, height: number): Grid {
  const rows = () =>
    Array.from({ length: height }, () => Array<string>(width).fill(' '));
  return { width, height, chars: rows(), roles: rows() };
}

function put(g: Grid, x: number, y: number, char: string, role: string): void {
  const chars = g.chars[y];
  const roles = g.roles[y];
  if (!chars || !roles || x < 0 || x >= g.width) return;
  chars[x] = char;
  roles[x] = role;
}

/**
 * Draws a picture's characters with their roles. Spaces show what is
 * behind, except inside an opaque shape (between a row's first and last
 * mark), so a near cloud hides the far one.
 */
function stamp(
  g: Grid,
  { lines, mask }: Picture,
  x: number,
  y: number,
  opaque = false
): void {
  lines.forEach((line, row) => {
    const start = opaque ? line.search(/\S/) : 0;
    const end = opaque ? line.trimEnd().length : line.length;
    for (let col = Math.max(0, start); col < end; col++) {
      const char = line[col] ?? ' ';
      if (char !== ' ' || opaque)
        put(g, x + col, y + row, char, mask[row]?.[col] ?? ' ');
    }
  });
}

/** A stable 32-bit hash: no Math.random, so frames repeat exactly. */
function hash(...values: number[]): number {
  let h = 2_166_136_261;
  for (const value of values) {
    h ^= value;
    h = Math.imul(h, 16_777_619);
  }
  h ^= h >>> 15;
  return h >>> 0;
}

const mod = (value: number, by: number): number => ((value % by) + by) % by;

/** The cloud the small pictures rain from: 13 × 3. */
const CLOUD: Picture = {
  lines: rawPicture('rain').lines.slice(0, 3),
  mask: rawPicture('rain').mask.slice(0, 3),
};

const asDistant = ({ lines, mask }: Picture): Picture => ({
  lines,
  mask: mask.map(row => row.replaceAll('c', 'C')),
});

/**
 * How the wind leans falling rain and snow: from its direction (where it
 * blows from) and speed, full lean at 40 km/h.
 */
export function windLean(speedKmh: number, direction: number | null): number {
  if (direction === null) return 0;
  const towards = -Math.sin((direction * Math.PI) / 180);
  return Math.round(towards * Math.min(1, speedKmh / 40) * 100) / 100;
}

interface Fall {
  /** Drops per cell of open sky. */
  readonly density: number;
  /** Rows a frame. */
  readonly speed: number;
  readonly kind: 'rain' | 'drizzle' | 'snow' | 'mixed';
}

const FALLS: Partial<Record<ConditionGroup, Fall>> = {
  drizzle: { density: 1 / 18, speed: 0.6, kind: 'drizzle' },
  rain: { density: 1 / 10, speed: 1, kind: 'rain' },
  'heavy-rain': { density: 1 / 5, speed: 1.5, kind: 'rain' },
  'freezing-rain': { density: 1 / 10, speed: 0.8, kind: 'mixed' },
  snow: { density: 1 / 14, speed: 0.4, kind: 'snow' },
  'heavy-snow': { density: 1 / 6, speed: 0.5, kind: 'snow' },
  thunderstorm: { density: 1 / 7, speed: 1.5, kind: 'rain' },
};

const HAIL_CODES = new Set([96, 99]);

/** The sky for one frame, as plain lines and their colour roles. */
export function liveScene(options: SceneOptions): Picture {
  const { width, height, frame, seed, code, isDay, lean } = options;
  const g = grid(width, height);
  if (width <= 0 || height <= 0) return { lines: [], mask: [] };
  const group = conditionGroup(code);
  const fall = FALLS[group];
  const clearish = group === 'clear' || group === 'partly-cloudy';
  const drift = lean < 0 ? -1 : 1;

  // Stars first, so everything else draws over them.
  if (clearish && !isDay) {
    const count = Math.round((width * height) / 45);
    for (let i = 0; i < count; i++) {
      const beat = Math.floor((frame + (hash(seed, i, 3) % 8)) / 4);
      const glyph = ['.', '*', '+', '.'][hash(seed, i, beat) % 4] ?? '.';
      put(g, hash(seed, i, 1) % width, hash(seed, i, 2) % height, glyph, '*');
    }
  }
  if (clearish) {
    const body = animatePicture(isDay ? 'sun' : 'moon', { frame, seed });
    stamp(g, body, width - ART_WIDTH - 1, 0);
  }

  // Clouds: a few drifting ones in a partly cloudy sky, banks otherwise.
  if (group === 'partly-cloudy') {
    const span = width + ART_WIDTH;
    for (let k = 0; k < Math.max(2, Math.round(width / 30)); k++) {
      const x =
        mod(hash(seed, k, 7) + drift * Math.floor(frame / 5), span) - ART_WIDTH;
      const y = 1 + mod(k * 4, Math.max(1, Math.floor(height / 2) - 2));
      stamp(g, k % 2 ? asDistant(CLOUD) : CLOUD, x, y, true);
    }
  }
  const layers =
    group === 'cloudy' ? Math.max(2, Math.floor(height / 4)) : fall ? 2 : 0;
  // Far rows first; each row of clouds is spaced a little apart and drifts
  // at its own pace, nearer ones faster.
  const SPACING = 14;
  for (let layer = layers - 1; layer >= 0; layer--) {
    const near = layer % 2 === 0;
    const speed = near ? 6 : 10;
    const offset = drift * Math.floor(frame / speed) + (near ? 0 : 7);
    for (let x = mod(offset, SPACING) - SPACING; x < width; x += SPACING)
      stamp(g, near ? CLOUD : asDistant(CLOUD), x, layer * 2, true);
  }

  const top = layers > 0 ? layers * 2 + 1 : 0;
  const open = height - top;
  if (fall && open > 0) {
    const count = Math.round(width * open * fall.density);
    const slant = lean > 0.35 ? '\\' : lean < -0.35 ? '/' : '|';
    for (let i = 0; i < count; i++) {
      const fallen = (hash(seed, i, 1) % (open * 7)) + frame * fall.speed;
      const y = top + mod(Math.floor(fallen), open);
      const sway =
        fall.kind === 'snow' ? Math.round(Math.sin((fallen + i) / 3)) : 0;
      const x = mod(
        (hash(seed, i, 2) % width) + Math.round(fallen * lean) + sway,
        width
      );
      const hail = HAIL_CODES.has(code ?? -1) && i % 3 === 0;
      if (hail) put(g, x, y, 'o', 'n');
      else if (fall.kind === 'snow' || (fall.kind === 'mixed' && i % 2))
        put(g, x, y, '*', 'n');
      else if (fall.kind === 'drizzle') put(g, x, y, "'", 'r');
      else put(g, x, y, slant, 'r');
    }
  }

  if (group === 'fog') {
    const pattern = '_ - ';
    for (let y = Math.floor(height / 4); y < height; y += 2) {
      const offset = Math.floor(frame / 4) * (y % 4 === 0 ? 1 : -1);
      for (let x = 0; x < width; x++) {
        const char = pattern[mod(x + offset, pattern.length)] ?? ' ';
        if (char !== ' ') put(g, x, y, char, 'f');
      }
    }
  }

  // Lightning: the clouds light up and a bolt comes down, twice a cycle.
  if (group === 'thunderstorm' && isFlash(frame, seed)) {
    for (const roles of g.roles)
      roles.forEach((role, x) => {
        if (role === 'c' || role === 'C') roles[x] = 'l';
      });
    const cycle = Math.floor((frame + seed) / 15);
    const bx = 6 + (hash(seed, cycle) % Math.max(1, width - 12));
    for (let k = 0; k < Math.min(8, open); k++) {
      const shifted = k % 2 === 1;
      put(g, shifted ? bx - 1 : bx, top + k, '/', 'l');
      if (shifted) put(g, bx, top + k, '_', 'l');
    }
  }

  return {
    lines: g.chars.map(row => row.join('')),
    mask: g.roles.map(row => row.join('')),
  };
}

export interface LiveOptions {
  readonly frame: number;
  readonly seed: number;
  /** Rows for the whole screen. ctx.width gives the columns. */
  readonly height: number;
}

/** Rows the panel takes under the sky. */
export const PANEL_HEIGHT = 5;
const MIN_SCREEN = { width: 30, height: PANEL_HEIGHT + 1 };

/** The readings under the sky: place, conditions, the next hours, credits. */
export function livePanel(report: WeatherReport, ctx: RenderContext): string[] {
  const { t, paint, symbols, width } = ctx;
  const current = report.current;
  const units = report.units;
  const sep = paint.dim(` ${symbols.separator} `);
  const temp = (value: number): string =>
    paint.temperature(value, units, formatTemperature(value, units, symbols));
  const quit = t.live.quit;
  const place = truncate(
    placeShort(report.location, t, symbols),
    Math.max(8, width - visibleWidth(quit) - 10),
    symbols.ellipsis
  );
  const title = `${paint.bold(place)}${current ? paint.dim(` ${symbols.separator} ${formatTime(current.time)}`) : ''}`;
  const gap = Math.max(1, width - visibleWidth(title) - visibleWidth(quit));
  const readings = current
    ? fitLine(
        [
          `${temp(current.temperature)} ${conditionText(current.weatherCode, t)}`,
          t.weather.feelsLike(
            formatTemperature(current.feelsLike, units, symbols)
          ),
          formatWind(
            current.windSpeed,
            current.windDirection,
            units,
            t,
            symbols
          ),
          `${t.weather.humidity} ${formatPercent(current.humidity, t)}`,
        ],
        sep,
        width
      )
    : t.weather.noData;
  const hours = fitLine(
    report.hourly.slice(1).flatMap(hour => {
      if (hour.temperature === null) return [];
      const chance = hour.precipitationProbability ?? 0;
      return [
        [
          paint.dim(formatTime(hour.time)),
          temp(hour.temperature),
          ...(chance >= 20 ? [paint.dim(formatPercent(chance, t))] : []),
        ].join(' '),
      ];
    }),
    '   ',
    width
  );
  const asOf = current
    ? report.freshness.stale
      ? t.live.offline(formatTime(current.time))
      : t.live.asOf(formatTime(current.time))
    : '';
  const credits = footer(report.attribution, { ...ctx, width: 1000 })[0] ?? '';
  return [
    paint.dim((symbols.unicode ? '─' : '-').repeat(width)),
    `${title}${' '.repeat(gap)}${paint.dim(quit)}`,
    readings,
    hours,
    truncate(
      asOf ? `${paint.dim(asOf)}${sep}${credits}` : credits,
      width,
      symbols.ellipsis
    ),
  ];
}

/** Whether a screen this size has room for the sky and the panel. */
export const liveFits = (width: number, height: number): boolean =>
  width >= MIN_SCREEN.width && height >= MIN_SCREEN.height;

/** The ASCII sky for a screen this size, or null without readings. */
function skyFor(
  report: WeatherReport,
  width: number,
  height: number,
  frame: number,
  seed: number
): Picture | null {
  const current = report.current;
  if (!current) return null;
  const kmh =
    report.units === 'imperial'
      ? current.windSpeed * 1.609_344
      : current.windSpeed;
  return liveScene({
    width,
    height,
    frame,
    seed,
    code: current.weatherCode,
    isDay: current.isDay,
    lean: windLean(kmh, current.windDirection),
  });
}

/** One screen with the sky as coloured characters, one per cell. */
export interface LiveCells {
  readonly sky: readonly (readonly string[])[];
  readonly panel: readonly string[];
}

/**
 * One screen, at most ctx.width columns wide: the sky cell by cell, so a
 * frame can write only the cells that changed, over the panel's lines.
 */
export function liveCells(
  report: WeatherReport,
  ctx: RenderContext,
  { frame, seed, height }: LiveOptions
): LiveCells {
  const { width } = ctx;
  if (!liveFits(width, height))
    return {
      sky: [],
      panel: [truncate(ctx.t.live.tooSmall, width, ctx.symbols.ellipsis)],
    };
  const panel = livePanel(report, ctx);
  const skyHeight = height - panel.length;
  const scene = skyFor(report, width, skyHeight, frame, seed);
  return {
    sky: scene
      ? paintCells(scene, ctx.paint, width)
      : Array.from({ length: skyHeight }, () => []),
    panel,
  };
}
