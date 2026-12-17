import { Ansis } from 'ansis';
import type { UnitSystem } from '../core/models.ts';
import { readable256, type Rgb } from './ansi256.ts';

/** 0 none, 1 basic 16 colours, 2 256 colours, 3 truecolor. */
export type ColorLevel = 0 | 1 | 2 | 3;

export type ArtRole =
  | 'sun'
  | 'moon'
  | 'star'
  | 'cloud'
  | 'cloudDark'
  | 'rain'
  | 'snow'
  | 'bolt'
  | 'fog';

export type UvLevel = 'low' | 'moderate' | 'high' | 'veryHigh' | 'extreme';

/** The terminal's background: colours are picked to read on it. */
export type Theme = 'dark' | 'light';

interface Palette {
  /** Temperature colour stops in °C, cold to hot. */
  readonly temperature: readonly (readonly [number, Rgb])[];
  readonly art: Record<ArtRole, Rgb>;
  readonly uv: Record<UvLevel, Rgb>;
  /** Good to worst, for air quality and pollen: green to purple. */
  readonly severity: readonly Rgb[];
  /** Rain from 60 %, and from 30 %; less is dim. */
  readonly rain: readonly [Rgb, Rgb];
}

/** For a dark background. */
const TEMPERATURE_STOPS: readonly (readonly [number, Rgb])[] = [
  [-20, [150, 130, 255]],
  [-5, [90, 150, 255]],
  [5, [60, 190, 220]],
  [15, [90, 200, 110]],
  [22, [215, 190, 60]],
  [28, [240, 145, 60]],
  [35, [245, 85, 85]],
];

const ART: Record<ArtRole, Rgb> = {
  sun: [245, 200, 70],
  moon: [215, 215, 230],
  star: [140, 140, 160],
  cloud: [160, 168, 178],
  // The bank behind, in overcast skies. A neutral grey: it stays a grey
  // at 256 colours and white at 16, where bluer greys turn blue or black.
  cloudDark: [128, 128, 128],
  rain: [80, 160, 255],
  snow: [210, 235, 255],
  bolt: [255, 215, 80],
  fog: [140, 148, 156],
};

const UV: Record<UvLevel, Rgb> = {
  low: [90, 200, 110],
  moderate: [215, 190, 60],
  high: [240, 145, 60],
  veryHigh: [235, 80, 80],
  extreme: [190, 110, 230],
};

const SEVERITY: readonly Rgb[] = [
  [90, 200, 110],
  [170, 200, 80],
  [215, 190, 60],
  [240, 145, 60],
  [235, 80, 80],
  [190, 110, 230],
];

const DARK: Palette = {
  temperature: TEMPERATURE_STOPS,
  art: ART,
  uv: UV,
  severity: SEVERITY,
  rain: [ART.rain, [120, 170, 220]],
};

/**
 * What a light theme is measured against: Solarized Light's background,
 * a little darker than white, so white passes as well.
 */
export const LIGHT_BACKGROUND: Rgb = [253, 246, 227];
/** WCAG AA: 4.5:1 for text, 3:1 for the shapes of the picture. */
export const TEXT_CONTRAST = 4.5;
export const ART_CONTRAST = 3;

const GREEN: Rgb = [40, 112, 30];
const OLIVE: Rgb = [95, 110, 0];
const OCHRE: Rgb = [140, 100, 0];
const ORANGE: Rgb = [185, 75, 0];
const CRIMSON: Rgb = [150, 20, 30];
const PURPLE: Rgb = [130, 40, 170];
const BLUE: Rgb = [30, 90, 200];

/**
 * For a light background: the same hues, dark enough to read. Text keeps
 * 4.5:1 and the picture 3:1 on LIGHT_BACKGROUND, at 256 colours too
 * (tests/unit/renderers/paint.test.ts). At 16 colours all of it is black,
 * red, blue or magenta: the greys stay under 127, which 16 colours show as
 * black rather than an invisible white, and nothing turns green, yellow
 * or cyan, which many light themes draw pale.
 */
const LIGHT: Palette = {
  temperature: [
    [-20, [110, 60, 200]],
    [-5, BLUE],
    [5, [0, 110, 130]],
    [15, GREEN],
    [22, OCHRE],
    [28, ORANGE],
    [35, CRIMSON],
  ],
  art: {
    sun: [195, 125, 0],
    moon: [120, 120, 150],
    star: [120, 120, 120],
    cloud: [125, 125, 125],
    cloudDark: [85, 85, 85],
    rain: BLUE,
    snow: [90, 120, 180],
    bolt: [190, 120, 0],
    fog: [115, 115, 115],
  },
  uv: {
    low: GREEN,
    moderate: OCHRE,
    high: ORANGE,
    veryHigh: CRIMSON,
    extreme: PURPLE,
  },
  severity: [GREEN, OLIVE, OCHRE, ORANGE, CRIMSON, PURPLE],
  rain: [BLUE, [70, 110, 160]],
};

const mix = (a: number, b: number, k: number): number =>
  Math.round(a + (b - a) * k);

/** The colour for a temperature, interpolated between the stops. */
export function temperatureRgb(celsius: number, theme: Theme = 'dark'): Rgb {
  let previous: readonly [number, Rgb] | undefined;
  for (const stop of (theme === 'light' ? LIGHT : DARK).temperature) {
    const [at, color] = stop;
    if (celsius <= at) {
      if (!previous) return color;
      const [from, low] = previous;
      const k = (celsius - from) / (at - from);
      return [
        mix(low[0], color[0], k),
        mix(low[1], color[1], k),
        mix(low[2], color[2], k),
      ];
    }
    previous = stop;
  }
  return previous ? previous[1] : [255, 255, 255];
}

export function toCelsius(value: number, units: UnitSystem): number {
  return units === 'metric' ? value : ((value - 32) * 5) / 9;
}

/** Styling for renderers. With level 0 every method returns its input. */
export interface Paint {
  readonly level: ColorLevel;
  readonly bold: (text: string) => string;
  readonly dim: (text: string) => string;
  readonly accent: (text: string) => string;
  readonly error: (text: string) => string;
  readonly warn: (text: string) => string;
  readonly temperature: (
    value: number,
    units: UnitSystem,
    text: string
  ) => string;
  readonly art: (role: ArtRole, text: string) => string;
  readonly uv: (level: UvLevel, text: string) => string;
  /** 0 good to 5 worst, as for air quality bands. */
  readonly severity: (rank: number, text: string) => string;
  /** Rain probability: stronger blue as it gets likelier. */
  readonly rain: (probability: number, text: string) => string;
}

export function createPaint(level: ColorLevel, theme: Theme = 'dark'): Paint {
  const a = new Ansis(level);
  const palette = theme === 'light' ? LIGHT : DARK;
  const codes = new Map<string, number>();
  const rgb = (color: Rgb, text: string, ratio = TEXT_CONTRAST): string => {
    if (theme === 'light' && level === 2) {
      // The nearest of the 256 colours can be lighter than the one asked
      // for; on a light background take the nearest that still reads.
      const key = `${color.join(',')}:${ratio}`;
      let code = codes.get(key);
      if (code === undefined) {
        code = readable256(color, LIGHT_BACKGROUND, ratio);
        codes.set(key, code);
      }
      return a.fg(code)(text);
    }
    return a.rgb(color[0], color[1], color[2])(text);
  };
  return {
    level,
    bold: text => a.bold(text),
    dim: text => a.dim(text),
    accent: text => a.cyan(text),
    error: text => a.red(text),
    warn: text => a.yellow(text),
    temperature: (value, units, text) =>
      rgb(temperatureRgb(toCelsius(value, units), theme), text),
    art: (role, text) => rgb(palette.art[role], text, ART_CONTRAST),
    uv: (uvLevel, text) => rgb(palette.uv[uvLevel], text),
    severity: (rank, text) =>
      rgb(
        palette.severity[
          Math.min(Math.max(Math.round(rank), 0), palette.severity.length - 1)
        ] ?? palette.uv.low,
        text
      ),
    rain: (probability, text) =>
      probability >= 60
        ? rgb(palette.rain[0], text)
        : probability >= 30
          ? rgb(palette.rain[1], text)
          : a.dim(text),
  };
}
