/** A colour as red, green and blue, 0 to 255. */
export type Rgb = readonly [number, number, number];

/** A channel as light, 0 to 1: the sRGB curve undone. */
const linear = (v: number): number => {
  const c = v / 255;
  return c <= 0.040_45 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** Relative luminance, the light WCAG measures contrast with. */
export function luminance([r, g, b]: Rgb): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG contrast between two colours, from 1 to 21. */
export function contrast(a: Rgb, b: Rgb): number {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** CIELAB, where distances follow what the eye sees. */
function lab([r, g, b]: Rgb): Rgb {
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)];
  const f = (t: number): number =>
    t > 0.008_856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((0.4124 * lr + 0.3576 * lg + 0.1805 * lb) / 0.950_47);
  const y = f(0.2126 * lr + 0.7152 * lg + 0.0722 * lb);
  const z = f((0.0193 * lr + 0.1192 * lg + 0.9505 * lb) / 1.088_83);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const distance = (a: Rgb, b: Rgb): number => {
  const [la, aa, ba] = lab(a);
  const [lb, ab, bb] = lab(b);
  return (la - lb) ** 2 + (aa - ab) ** 2 + (ba - bb) ** 2;
};

/** The six levels of each channel in the 6 × 6 × 6 cube. */
const level = (i: number): number => (i === 0 ? 0 : 55 + i * 40);

/**
 * The colour shown for one of the 256 from 16 up: the cube, then the
 * grey ramp. The first 16 are the terminal theme's own.
 */
export function xterm256(code: number): Rgb {
  if (code >= 232) {
    const grey = 8 + (code - 232) * 10;
    return [grey, grey, grey];
  }
  const i = code - 16;
  return [
    level(Math.floor(i / 36)),
    level(Math.floor(i / 6) % 6),
    level(i % 6),
  ];
}

/**
 * The nearest of the 256 colours: the 6 × 6 × 6 cube or the grey ramp,
 * whichever looks closer. By plain RGB distance a cloudy sky's bluish
 * greys go teal or lavender.
 */
export function ansi256([r, g, b]: Rgb): number {
  const step = (v: number): number =>
    v < 48 ? 0 : v < 115 ? 1 : Math.min(5, Math.floor((v - 35) / 40));
  const [cr, cg, cb] = [step(r), step(g), step(b)];
  const cube: Rgb = [level(cr), level(cg), level(cb)];
  const average = (r + g + b) / 3;
  const greyIndex = Math.max(0, Math.min(23, Math.round((average - 8) / 10)));
  const grey = 8 + greyIndex * 10;
  return distance([grey, grey, grey], [r, g, b]) < distance(cube, [r, g, b])
    ? 232 + greyIndex
    : 16 + 36 * cr + 6 * cg + cb;
}

/**
 * The nearest of the 256 colours that keeps `ratio` contrast with
 * `background`. On a light background the nearest one is often lighter
 * than the colour asked for, and no longer readable.
 */
export function readable256(c: Rgb, background: Rgb, ratio: number): number {
  const nearest = ansi256(c);
  if (contrast(xterm256(nearest), background) >= ratio) return nearest;
  let best = 16;
  let closest = Infinity;
  for (let code = 16; code < 256; code++) {
    const candidate = xterm256(code);
    if (contrast(candidate, background) < ratio) continue;
    const d = distance(candidate, c);
    if (d < closest) {
      best = code;
      closest = d;
    }
  }
  return best;
}
