import {
  ART_WIDTH,
  paintPicture,
  rawPicture,
  type Picture,
  type PictureName,
} from './ascii-art.ts';
import type { Paint } from './paint.ts';

/**
 * Frames for `now --animate` and `skycast live`: the condition picture with
 * its weather moving. Pure and deterministic, so frames are snapshot tested:
 * the same picture, frame number and seed always draw the same.
 *
 * - Rain, drizzle, sleet and snow fall: row 3 moves down to row 4, leaning
 *   as the picture does, and new drops appear above. Bolts stay put.
 * - Storms flash: the cloud lights up for a frame, twice.
 * - Fog drifts, alternate rows the opposite way.
 * - Stars twinkle; the sun's side rays shimmer.
 * - Clouds drift, the back bank one way and the front cloud the other.
 */

export interface FrameOptions {
  readonly frame: number;
  /** Varies twinkles and flashes between runs; 0 in tests. */
  readonly seed?: number;
}

type Row = { chars: string[]; roles: string[] };

const FALL_PICTURES = new Set<PictureName>([
  'drizzle',
  'rain',
  'heavyRain',
  'sleet',
  'snow',
  'heavySnow',
  'thunder',
  'thunderHail',
  'showersDay',
  'showersNight',
  'snowShowersDay',
  'snowShowersNight',
]);
const STORMS = new Set<PictureName>(['thunder', 'thunderHail']);
const DRIFTING = new Set<PictureName>(['cloudy', 'partlyDay', 'partlyNight']);
/** Roles that fall; everything else in rows 3–4 (bolts) stays. */
const PARTICLES = new Set(['r', 'n']);

const toRows = ({ lines, mask }: Picture): Row[] =>
  lines.map((line, i) => ({
    chars: line.padEnd(ART_WIDTH).split('').slice(0, ART_WIDTH),
    roles: (mask[i] ?? '').padEnd(ART_WIDTH).split('').slice(0, ART_WIDTH),
  }));

const toPicture = (rows: readonly Row[]): Picture => ({
  lines: rows.map(row => row.chars.join('')),
  mask: rows.map(row => row.roles.join('')),
});

const blank = (): Row => ({
  chars: Array<string>(ART_WIDTH).fill(' '),
  roles: Array<string>(ART_WIDTH).fill(' '),
});

/** The cells of `row` whose role passes, moved `by` columns; others blank. */
function layer(row: Row, keep: (role: string) => boolean, by: number): Row {
  const out = blank();
  // Never push a drawn cell off the edge: such a layer stays where it is.
  const fits = row.chars.every(
    (char, col) =>
      char === ' ' ||
      !keep(row.roles[col] ?? ' ') ||
      (col + by >= 0 && col + by < ART_WIDTH)
  );
  const shift = fits ? by : 0;
  row.chars.forEach((char, col) => {
    const role = row.roles[col] ?? ' ';
    if (char === ' ' || !keep(role)) return;
    out.chars[col + shift] = char;
    out.roles[col + shift] = role;
  });
  return out;
}

/** `top` drawn over `bottom`. */
function over(top: Row, bottom: Row): Row {
  return {
    chars: top.chars.map((char, i) =>
      char === ' ' ? (bottom.chars[i] ?? ' ') : char
    ),
    roles: top.chars.map((char, i) =>
      char === ' ' ? (bottom.roles[i] ?? ' ') : (top.roles[i] ?? ' ')
    ),
  };
}

/** A small, stable hash for twinkles: no Math.random. */
function hash(...values: number[]): number {
  let h = 2_166_136_261;
  for (const value of values) {
    h ^= value;
    h = Math.imul(h, 16_777_619);
  }
  return (h >>> 0) % 1000;
}

const not =
  (set: ReadonlySet<string>) =>
  (role: string): boolean =>
    !set.has(role);
const isIn =
  (set: ReadonlySet<string>) =>
  (role: string): boolean =>
    set.has(role);

/** Whether a storm's cloud is lit on this frame: two flashes a cycle. */
export function isFlash(frame: number, seed = 0): boolean {
  const phase = (frame + seed) % 15;
  return phase === 5 || phase === 7;
}

/** The picture for one frame. */
export function animatePicture(
  name: PictureName,
  { frame, seed = 0 }: FrameOptions
): Picture {
  const rows = toRows(rawPicture(name));

  if (FALL_PICTURES.has(name)) {
    // Row 3 alternates by a column each frame; row 4 shows where row 3's
    // drops were a frame ago, with the picture's own lean.
    const [, , , top, bottom] = rows;
    if (top && bottom) {
      // Bolts in front of the falling drops.
      const at = (row: Row, by: number): Row =>
        over(layer(row, not(PARTICLES), 0), layer(row, isIn(PARTICLES), by));
      rows[3] = at(top, frame % 2);
      rows[4] = at(bottom, (frame + 1) % 2);
    }
  }

  if (STORMS.has(name) && isFlash(frame, seed)) {
    for (const row of rows)
      row.roles = row.roles.map(role =>
        role === 'c' || role === 'C' ? 'l' : role
      );
  }

  if (name === 'fog') {
    const drift = Math.floor(frame / 3) % 2;
    rows.forEach((row, i) => {
      rows[i] = layer(row, () => true, i % 2 === 0 ? drift : -drift);
    });
  }

  if (DRIFTING.has(name)) {
    const drift = Math.floor(frame / 8) % 2;
    rows.forEach((row, i) => {
      const back = layer(row, role => role === 'C', -drift);
      const front = layer(row, role => role === 'c', drift);
      const rest = layer(row, role => role !== 'c' && role !== 'C', 0);
      rows[i] = over(front, over(rest, back));
    });
  }

  // Stars twinkle, each on its own beat; the sun's side rays shimmer.
  const beat = Math.floor(frame / 3);
  rows.forEach((row, r) => {
    row.chars = row.chars.map((char, c) => {
      const role = row.roles[c];
      if (role === '*' && (char === '*' || char === '.' || char === '+'))
        return ['*', '+', '.'][hash(seed, r, c, beat) % 3] ?? char;
      if (role === 's' && char === '-' && beat % 2 === 1) return '=';
      return char;
    });
  });

  return toPicture(rows);
}

/** One coloured frame, each line ART_WIDTH columns. */
export function drawFrame(
  name: PictureName,
  options: FrameOptions,
  paint: Paint
): string[] {
  return paintPicture(animatePicture(name, options), paint);
}
