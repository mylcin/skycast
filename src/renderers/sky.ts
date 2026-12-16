import { conditionGroup, type ConditionGroup } from '../core/conditions.ts';
import type { WeatherReport } from '../core/models.ts';
import { SYNODIC_MONTH } from '../core/moon.ts';
import { moonPosition, sunPosition } from '../core/sun.ts';
import type { ColorLevel } from './paint.ts';

/**
 * The sky picture for `now`, `now --animate` and `skycast live`, drawn from
 * the data: the sun where it really is for the place and time, the sky's
 * colour from its height, the moon in its phase, as much cloud as the cloud
 * cover says drifting with the wind, and rain, drizzle, sleet or snow
 * leaning with it, as much as is falling. Storms flash; fog drifts.
 *
 * The sky is a layer of pixels drawn with half blocks (▀): each cell holds
 * two square pixels, its foreground colour on top and its background below.
 * Falling drops and flakes, splashes and stars are characters drawn over
 * it, so the picture still reads as a terminal's.
 *
 * It needs 256 colours or more and Unicode; the 13 × 5 ASCII pictures in
 * ascii-art.ts stay for everything else. Deterministic: the same scene,
 * seed, size and steps always draw the same cells.
 */

export type Rgb = readonly [number, number, number];

/** A sun or moon: how high it is, and where across the picture. */
export interface SkyBody {
  /** Degrees above the horizon. */
  readonly elevation: number;
  /** 0 at the left edge to 1 at the right. */
  readonly x: number;
}

export type FallKind = 'rain' | 'drizzle' | 'freezing' | 'snow';

export interface Fall {
  readonly kind: FallKind;
  /** mm an hour (water equivalent for snow). */
  readonly amount: number;
  /** Hailstones among the drops. */
  readonly hail: boolean;
}

/** Everything the picture shows, taken from a report by skyScene. */
export interface SkyScene {
  readonly sun: SkyBody;
  /** 0 new moon, 0.5 full; null when it isn't up at night. */
  readonly moon: (SkyBody & { readonly phase: number }) | null;
  /** Cloud cover, 0 to 1. */
  readonly cover: number;
  readonly windKmh: number;
  /** Degrees the wind blows from; null when calm or unknown. */
  readonly windFrom: number | null;
  readonly fall: Fall | null;
  readonly storm: boolean;
  /** 0 to 1. */
  readonly fog: number;
  /** Snow lying on the ground, 0 to 1. */
  readonly groundSnow: number;
}

/** One terminal cell: a half block, a space or a character over the sky. */
export interface SkyCell {
  readonly ch: string;
  /** The top pixel for a half block, the character's colour otherwise. */
  readonly fg: Rgb;
  /** The bottom pixel, or the whole cell's colour. */
  readonly bg: Rgb;
}

/** Frames a second for `now --animate` and `live`. */
export const SKY_FPS = 20;
/** The still picture is the sky after this long, so the rain has spread. */
export const SKY_WARM_UP = 1.5;

// ------------------------------------------------------------ the scene

/** [least, most, when unknown] cover for a condition, so they agree. */
const COVER: Record<ConditionGroup, readonly [number, number, number]> = {
  clear: [0, 0.3, 0.05],
  'partly-cloudy': [0.25, 0.7, 0.45],
  cloudy: [0.85, 1, 0.95],
  // Fog is a veil of its own; above it, the sky shows through a little.
  fog: [0.2, 0.6, 0.45],
  drizzle: [0.75, 1, 0.9],
  rain: [0.7, 1, 0.9],
  'heavy-rain': [0.85, 1, 0.97],
  'freezing-rain': [0.8, 1, 0.95],
  snow: [0.6, 1, 0.85],
  'heavy-snow': [0.85, 1, 0.95],
  thunderstorm: [0.9, 1, 1],
  unknown: [0, 1, 0.3],
};

/** What falls, and how much when the report doesn't say. */
const FALLS: Partial<
  Record<ConditionGroup, { kind: FallKind; amount: number }>
> = {
  drizzle: { kind: 'drizzle', amount: 0.4 },
  rain: { kind: 'rain', amount: 2 },
  'heavy-rain': { kind: 'rain', amount: 7 },
  'freezing-rain': { kind: 'freezing', amount: 1.5 },
  snow: { kind: 'snow', amount: 0.6 },
  'heavy-snow': { kind: 'snow', amount: 2 },
  thunderstorm: { kind: 'rain', amount: 6 },
};

/**
 * Showers fall from heaped clouds with sky between them, so they get a
 * cover of their own rather than their rain or snow group's.
 */
const SHOWERS = new Set([80, 81, 82, 85, 86]);
const SHOWER_COVER = [0.4, 0.8, 0.65] as const;

const HAIL = new Set([96, 99]);
/** A new moon, 6 January 2000 18:14 UTC, for when the report has no phase. */
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

const clamp = (x: number, lo = 0, hi = 1): number =>
  Math.max(lo, Math.min(hi, x));

/**
 * Across the picture, facing the equator: the sun at its highest is in
 * the middle, east on the left in the north and on the right in the south.
 */
function across(azimuth: number, latitude: number): number {
  const facing = latitude >= 0 ? 180 : 0;
  const offset = ((((azimuth - facing + 540) % 360) + 360) % 360) - 180;
  return clamp(0.5 + (offset / 180) * 0.9, 0.08, 0.92);
}

/**
 * The scene for a report, at the time of its current conditions. The
 * condition decides the kind of sky, the readings how much: a rainy
 * report's sky is never clear, whatever its cloud cover says.
 */
export function skyScene(report: WeatherReport): SkyScene | null {
  const current = report.current;
  if (!current) return null;
  const place = report.location;
  const at =
    Date.parse(`${current.time.slice(0, 16)}:00Z`) -
    report.utcOffsetSeconds * 1000;
  const imperial = report.units === 'imperial';
  const group = conditionGroup(current.weatherCode);

  // Follow the report's day or night; the astronomy says how high. A
  // simulated night, or a cached report long out of date, gets a typical
  // height instead.
  const sun = sunPosition(at, place);
  const elevation = current.isDay
    ? sun.elevation > -3
      ? Math.max(sun.elevation, 1)
      : 25
    : sun.elevation < 3
      ? Math.min(sun.elevation, -1)
      : -20;

  const today = report.daily.find(
    day => day.date === current.time.slice(0, 10)
  );
  const phase =
    today?.moon?.phase ?? ((at - NEW_MOON) / 86_400_000 / SYNODIC_MONTH) % 1;
  const moon = moonPosition(at, place);
  const moonUp = elevation < -4 && moon.elevation > -2;

  // A reading a little outside the condition's range is pulled in; one
  // far outside it (a simulated condition, say) gives way to the typical.
  const [least, most, typical] = SHOWERS.has(current.weatherCode)
    ? SHOWER_COVER
    : COVER[group];
  const measured =
    current.cloudCover === null ? typical : current.cloudCover / 100;
  const cover =
    measured < least - 0.15 || measured > most + 0.15
      ? typical
      : clamp(measured, least, most);

  const base = FALLS[group];
  let fall: Fall | null = null;
  if (base) {
    const measured =
      current.precipitation === null
        ? 0
        : current.precipitation * (imperial ? 25.4 : 1);
    fall = {
      kind: base.kind,
      amount:
        measured > 0
          ? clamp(measured, base.amount * 0.5, base.amount * 2.5)
          : base.amount,
      hail: HAIL.has(current.weatherCode),
    };
  }

  return {
    sun: { elevation, x: across(sun.azimuth, place.latitude) },
    moon: moonUp
      ? {
          elevation: moon.elevation,
          x: across(moon.azimuth, place.latitude),
          phase: ((phase % 1) + 1) % 1,
        }
      : null,
    cover,
    windKmh: current.windSpeed * (imperial ? 1.609_344 : 1),
    windFrom: current.windDirection,
    fall,
    storm: group === 'thunderstorm',
    fog: group === 'fog' ? 1 : 0,
    groundSnow: group === 'heavy-snow' ? 0.75 : group === 'snow' ? 0.45 : 0,
  };
}

/** A seed that stays the same for a place, so its picture does too. */
export function skySeed(report: WeatherReport): number {
  const { latitude, longitude } = report.location;
  return (
    (Math.round(latitude * 1000) * 31 + Math.round(longitude * 1000)) >>> 0
  );
}

// ------------------------------------------------------------ colour

const BLACK: Rgb = [0, 0, 0];
const WHITE: Rgb = [255, 255, 255];

const hex = (value: number): Rgb => [
  (value >> 16) & 255,
  (value >> 8) & 255,
  value & 255,
];

const smooth = (from: number, to: number, x: number): number => {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};

const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  const k = clamp(t);
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
};

const add = (a: Rgb, b: Rgb, t: number): Rgb => [
  Math.min(255, a[0] + b[0] * t),
  Math.min(255, a[1] + b[1] * t),
  Math.min(255, a[2] + b[2] * t),
];

const luminance = ([r, g, b]: Rgb): number =>
  (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

/** Steps of 4, so slow drifts don't rewrite a cell every frame. */
const quantise = ([r, g, b]: Rgb): Rgb => [
  Math.min(252, Math.round(r / 4) * 4),
  Math.min(252, Math.round(g / 4) * 4),
  Math.min(252, Math.round(b / 4) * 4),
];

const contrast = (a: Rgb, b: Rgb): number =>
  Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);

/** Sky colour at the zenith and the horizon by the sun's height. */
const SKY_STOPS: readonly (readonly [number, number, number])[] = [
  [-18, 0x04060d, 0x0b1124],
  [-8, 0x080d22, 0x1b2147],
  [-2, 0x171a3d, 0x6e3a52],
  [1, 0x283163, 0xe07a3f],
  [6, 0x2e5791, 0xefae69],
  [15, 0x2a64a8, 0xa6c9e6],
  [40, 0x2360ad, 0x9bc5ea],
];

function skyColours(scene: SkyScene): { top: Rgb; horizon: Rgb } {
  const e = scene.sun.elevation;
  const [first] = SKY_STOPS;
  let top = hex(first?.[1] ?? 0);
  let horizon = hex(first?.[2] ?? 0);
  for (let i = 1; i < SKY_STOPS.length; i++) {
    const [e0, t0, h0] = SKY_STOPS[i - 1] ?? [0, 0, 0];
    const [e1, t1, h1] = SKY_STOPS[i] ?? [0, 0, 0];
    if (e >= e0) {
      const k = smooth(e0, e1, e);
      top = mix(hex(t0), hex(t1), k);
      horizon = mix(hex(h0), hex(h1), k);
    }
  }
  // Cloud, rain and fog grey the sky.
  const grey = mix(hex(0x14171e), hex(0x5b626c), smooth(-6, 4, e));
  const veil =
    scene.cover * 0.45 +
    (scene.fall ? 0.25 : 0) +
    (scene.storm ? 0.15 : 0) +
    scene.fog * 0.3;
  return {
    top: mix(top, mix(grey, BLACK, 0.25), veil),
    horizon: mix(horizon, grey, veil),
  };
}

/** How much of the sky is one deck of cloud, rather than clouds. */
const overcastOf = (scene: SkyScene): number => smooth(0.75, 0.95, scene.cover);

function cloudColours(scene: SkyScene): { lit: Rgb; shade: Rgb } {
  const e = scene.sun.elevation;
  const dusk = smooth(-6, 0, e);
  const day = smooth(3, 12, e);
  let lit = mix(hex(0x4b5268), hex(0xf4b48a), dusk);
  let shade = mix(hex(0x232733), hex(0x6a5370), dusk);
  lit = mix(lit, hex(0xf2f5f9), day);
  shade = mix(shade, hex(0x9aa4b0), day);
  // The sun can't reach the underside of a whole deck: it stays grey, a
  // little lighter overhead by day, without the sunset's colours.
  const overcast = overcastOf(scene);
  lit = mix(
    lit,
    mix(mix(hex(0x3a3f4b), hex(0x6c707c), dusk), hex(0xd6dbe2), day),
    overcast
  );
  shade = mix(
    shade,
    mix(mix(hex(0x1b1e26), hex(0x3d404b), dusk), hex(0x858d98), day),
    overcast
  );
  // Rain clouds are darker, storm clouds darker still.
  const wet = (scene.fall ? 0.45 : 0) + (scene.storm ? 0.35 : 0);
  const light = smooth(-6, 4, e);
  return {
    lit: mix(lit, mix(hex(0x3d424c), hex(0x8d949e), light), wet),
    shade: mix(shade, mix(hex(0x15171c), hex(0x565d67), light), wet),
  };
}

// ------------------------------------------------------------ noise

/** A seeded generator (mulberry32): the same seed, the same numbers. */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function lattice(x: number, y: number): number {
  let h = (Math.imul(x, 374_761_393) + Math.imul(y, 668_265_263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1_274_126_177);
  h ^= h >>> 16;
  return (h >>> 0) / 4_294_967_296;
}

/** Smooth value noise, 0 to 1. */
function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = lattice(ix, iy);
  const b = lattice(ix + 1, iy);
  const c = lattice(ix, iy + 1);
  const d = lattice(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const fbm = (x: number, y: number): number =>
  0.55 * noise(x, y) +
  0.3 * noise(x * 2.03, y * 2.03) +
  0.15 * noise(x * 4.1, y * 4.1);

// ------------------------------------------------------------ the sky

/** How falling things lean: −1 left to 1 right, full at 40 km/h. */
export function fallLean(kmh: number, from: number | null): number {
  if (from === null) return 0;
  return -Math.sin((from * Math.PI) / 180) * Math.min(1, kmh / 40);
}

interface Drop {
  x: number;
  y: number;
  speed: number;
  near: boolean;
  /** Hail or an ice pellet rather than a drop. */
  pellet: boolean;
  sway: number;
  phase: number;
  shade: number;
}

interface Splash {
  readonly x: number;
  age: number;
}

interface Star {
  readonly x: number;
  readonly y: number;
  readonly period: number;
  readonly phase: number;
}

interface Bolt {
  readonly start: number;
  readonly path: readonly (readonly [number, number])[];
}

/** Pixels a second, near and far. */
const SPEED: Record<FallKind, readonly [number, number]> = {
  rain: [19, 12],
  freezing: [16, 10],
  drizzle: [11, 7],
  snow: [3.6, 2.2],
};

const RAIN_LIGHT = hex(0xa9c3ee);
const RAIN_DARK = hex(0x33445f);
const ICE = hex(0xe4eefc);
const SNOW = hex(0xf4f7fb);
const STAR = hex(0xf4f1de);

/**
 * A sky that moves: advance it, then draw it. Rain and snow are particles
 * that keep their places between frames; clouds drift and stars twinkle
 * with the clock.
 */
export class Sky {
  private scene: SkyScene;
  private readonly next: () => number;
  private time = 0;
  private width = 0;
  private height = 0;
  private drops: Drop[] = [];
  private splashes: Splash[] = [];
  private stars: Star[] = [];
  private snowOnGround: number[] = [];
  private bolt: Bolt | undefined;
  private nextFlash: number;

  constructor(scene: SkyScene, seed: number, width: number, height: number) {
    this.scene = scene;
    this.next = random(seed);
    // The first flash comes after the still picture, and early enough to
    // be seen in the short animation `now` plays (under two seconds).
    this.nextFlash = SKY_WARM_UP + 0.4 + this.next() * 0.8;
    this.resize(width, height);
  }

  /** Seconds since the sky started. */
  get clock(): number {
    return this.time;
  }

  /** Changes the weather in place: the drops keep falling if they still can. */
  setScene(scene: SkyScene): void {
    const before = this.scene;
    this.scene = scene;
    const night = (s: SkyScene): boolean => s.sun.elevation < -6;
    if (
      before.fall?.kind !== scene.fall?.kind ||
      night(before) !== night(scene) ||
      before.groundSnow !== scene.groundSnow
    )
      this.layout();
  }

  /** Lays the sky out again for `width` × `height` cells, if that's new. */
  resize(width: number, height: number): void {
    if (width === this.width && height === this.height) return;
    this.width = Math.max(1, width);
    this.height = Math.max(2, height);
    this.layout();
  }

  /** Pixel rows of sky; the last cell row is ground. */
  private get skyPx(): number {
    return 2 * this.height - 2;
  }

  private layout(): void {
    const { width: w, skyPx, scene } = this;
    const r = this.next;
    this.stars = [];
    if (scene.sun.elevation < -6) {
      const count = w * skyPx * 0.03 * (1 - scene.cover) * (1 - scene.fog);
      for (let i = 0; i < count; i++)
        this.stars.push({
          x: r() * w,
          y: r() * skyPx * 0.8,
          period: 2 + r() * 5,
          phase: r() * Math.PI * 2,
        });
    }
    this.snowOnGround = Array.from(
      { length: w },
      (_, x) => scene.groundSnow * (0.75 + 0.5 * noise(x * 0.25, 9))
    );
    // Splashes and a bolt belong to the old size: their cells would be wrong.
    this.splashes = [];
    this.bolt = undefined;
    this.drops = [];
    const fall = scene.fall;
    if (!fall) return;
    const rate =
      fall.kind === 'snow'
        ? 0.06 * Math.min(3, 0.6 + fall.amount * 1.5)
        : 0.05 *
          Math.min(4, 0.5 + fall.amount / 2) *
          (fall.kind === 'drizzle' ? 1.3 : 1);
    for (let i = 0; i < w * skyPx * rate; i++) {
      const drop = this.newDrop();
      drop.y = r() * skyPx;
      this.drops.push(drop);
    }
  }

  private newDrop(): Drop {
    const r = this.next;
    const fall = this.scene.fall;
    const kind = fall?.kind ?? 'rain';
    const near = r() < 0.45;
    const [nearSpeed, farSpeed] = SPEED[kind];
    const snow = kind === 'snow';
    const speed =
      (near ? nearSpeed : farSpeed) *
      (snow ? 0.8 + r() * 0.4 : 0.85 + r() * 0.3);
    const pellet =
      (kind === 'freezing' && r() < 0.35) ||
      (fall?.hail === true && near && r() < 0.25);
    // Enter from the windward side too, so a leaning fall leaves no gap.
    const travel = this.skyPx * this.lean() * (snow ? 1.2 : 0.55);
    return {
      x: r() * (this.width + Math.abs(travel)) - (travel > 0 ? travel : 0),
      y: -r() * 6,
      speed: pellet ? speed * 1.15 : speed,
      near,
      pellet,
      sway: snow ? 0.6 + r() * 1.2 : 0,
      phase: r() * Math.PI * 2,
      shade: 0.75 + r() * 0.25,
    };
  }

  private lean(): number {
    return fallLean(this.scene.windKmh, this.scene.windFrom);
  }

  private swayX(d: Drop): number {
    return d.x + d.sway * Math.sin(this.time * 1.3 + d.phase);
  }

  /** Moves the sky on by `dt` seconds. */
  advance(dt: number): void {
    this.time += dt;
    const { skyPx, width } = this;
    const snow = this.scene.fall?.kind === 'snow';
    const drift = this.lean() * (snow ? 0.35 : 0.55);
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i];
      if (!d) continue;
      d.y += d.speed * dt;
      d.x += d.speed * dt * drift;
      if (d.y < skyPx - 0.2) continue;
      const col = Math.floor(this.swayX(d));
      if (col >= 0 && col < width) {
        if (snow)
          this.snowOnGround[col] = Math.min(
            1.6,
            (this.snowOnGround[col] ?? 0) + 0.015
          );
        else if (d.near && this.scene.fall?.kind !== 'drizzle')
          this.splashes.push({ x: col, age: 0 });
      }
      this.drops[i] = this.newDrop();
    }
    for (const s of this.splashes) s.age += dt;
    this.splashes = this.splashes.filter(s => s.age < 0.16);
    if (this.scene.storm && this.time >= this.nextFlash) {
      this.bolt = { start: this.time, path: this.boltPath() };
      this.nextFlash = this.time + 2.2 + this.next() * 4;
    }
  }

  private boltPath(): [number, number][] {
    const r = this.next;
    let x = Math.floor(this.width * (0.2 + r() * 0.6));
    const path: [number, number][] = [];
    for (let y = Math.floor(this.skyPx * 0.3); y < this.skyPx; y++) {
      path.push([x, y]);
      const k = r();
      x += k < 0.3 ? -1 : k > 0.7 ? 1 : 0;
    }
    return path;
  }

  /** How bright a flash is now: a jolt that fades, then a flicker. */
  private flash(): number {
    if (!this.bolt) return 0;
    const a = this.time - this.bolt.start;
    if (a < 0 || a > 1.2) return 0;
    return Math.exp(-a / 0.16) + 0.55 * Math.exp(-((a - 0.3) ** 2) / 0.003);
  }

  /** Where a body at `elevation` and `x` is, in pixels. */
  private place(body: SkyBody, radius: number): [number, number] {
    const { width, skyPx } = this;
    // The disc clears the horizon over its first few degrees, then climbs;
    // it is never cut by the picture's sides.
    const lift = smooth(-1.5, 5, body.elevation) * (radius + 0.5);
    const high = clamp(body.elevation / 60);
    return [
      clamp(width * body.x, radius + 0.5, width - radius - 0.5),
      Math.max(
        radius * 0.8,
        skyPx - lift - high * Math.max(0, skyPx - 2 * radius - 1)
      ),
    ];
  }

  private ground(depth: number, x: number): Rgb {
    const { scene } = this;
    const e = scene.sun.elevation;
    const light = smooth(-6, 8, e);
    let c =
      depth === 0
        ? mix(hex(0x15181b), hex(0x33402f), light)
        : mix(hex(0x0e1012), hex(0x253022), light);
    if (e > -3 && e < 6) c = mix(c, hex(0x4a2f2a), 0.35);
    if (scene.fall?.kind === 'freezing' && depth === 0)
      c = mix(c, mix(hex(0x39424e), hex(0x8b9bb0), light), 0.4);
    const snow = (this.snowOnGround[x] ?? 0) - depth * 0.6;
    if (snow > 0)
      c = mix(
        c,
        mix(hex(0x8d97b5), hex(0xe8edf6), smooth(-6, 4, e)),
        clamp(snow * 1.4)
      );
    if (scene.fog > 0)
      c = mix(c, mix(hex(0x2b2f38), hex(0xa9afb6), light), 0.6 * scene.fog);
    return c;
  }

  /** The sky as it is now: `height` rows of `width` cells. */
  draw(): SkyCell[][] {
    const { width: w, height: h, skyPx, scene, time: t } = this;
    const px: Rgb[] = new Array<Rgb>(w * 2 * h);
    const at = (x: number, y: number): Rgb => px[y * w + x] ?? BLACK;
    const set = (x: number, y: number, c: Rgb): void => {
      px[y * w + x] = c;
    };
    const { top, horizon } = skyColours(scene);
    const flash = this.flash();
    const lean = this.lean();

    for (let y = 0; y < 2 * h; y++)
      for (let x = 0; x < w; x++)
        set(
          x,
          y,
          y < skyPx
            ? mix(top, horizon, (y / Math.max(1, skyPx - 1)) ** 1.6)
            : this.ground(y - skyPx, x)
        );

    // The sun, behind everything but the ground. Heavy cloud hides its
    // disc and leaves a glow.
    const sunRadius = clamp(h * 0.32, 2.4, 5.5);
    const sunAt =
      scene.sun.elevation > -3 ? this.place(scene.sun, sunRadius) : undefined;
    if (sunAt) {
      const [sx, sy] = sunAt;
      const low = 1 - smooth(2, 14, scene.sun.elevation);
      const disc = mix(hex(0xfff4c2), hex(0xffa04d), low);
      const glow = mix(hex(0xfff0b0), hex(0xff8a3d), low);
      const pulse = 1 + 0.06 * Math.sin(t * 1.7);
      const shown = (1 - smooth(0.6, 0.9, scene.cover)) * (1 - 0.7 * scene.fog);
      const halo = (1 - 0.6 * scene.cover) * (1 - 0.4 * scene.fog);
      for (let y = 0; y < skyPx; y++)
        for (let x = 0; x < w; x++) {
          const d = Math.hypot(x + 0.5 - sx, y + 0.5 - sy);
          const g = clamp(1 - d / (sunRadius * 3.2 * pulse)) ** 2;
          let c = add(at(x, y), glow, g * 0.45 * halo);
          c = mix(c, disc, smooth(sunRadius + 0.6, sunRadius - 0.4, d) * shown);
          set(x, y, c);
        }
    }

    // The moon, lit as much as its phase.
    const moonRadius = clamp(h * 0.48, 3.2, 7);
    const moonAt = scene.moon ? this.place(scene.moon, moonRadius) : undefined;
    if (scene.moon && moonAt) {
      const [mx, my] = moonAt;
      const k = Math.cos(2 * Math.PI * scene.moon.phase);
      const waxing = scene.moon.phase < 0.5;
      // Falling rain or snow veils it as heavier cloud would.
      const veiled = Math.max(scene.cover, scene.fall ? 0.92 : 0);
      const shown = (1 - smooth(0.7, 0.95, veiled)) * (1 - 0.6 * scene.fog);
      for (let y = 0; y < skyPx; y++)
        for (let x = 0; x < w; x++) {
          const u = (x + 0.5 - mx) / moonRadius;
          const v = (y + 0.5 - my) / moonRadius;
          const d = Math.hypot(u, v);
          let c = add(at(x, y), hex(0x8b93b8), clamp(1 - d / 3.2) ** 2 * 0.28);
          if (d <= 1.25) {
            const edge = k * Math.sqrt(Math.max(0, 1 - v * v));
            const lit = waxing
              ? smooth(edge - 0.18, edge + 0.18, u)
              : smooth(-edge + 0.18, -edge - 0.18, u);
            const mare =
              1 - 0.1 * smooth(0.5, 0.72, noise(u * 1.8 + 7, v * 1.8 + 3));
            const face = mix(
              hex(0x262a38),
              mix(BLACK, hex(0xefe9cc), mare),
              lit
            );
            c = mix(c, face, smooth(1.12, 0.9, d) * shown);
          }
          set(x, y, c);
        }
    }

    // Clouds: drifting noise, as much of the sky as the cover says, thinning
    // around a sun or moon that isn't hidden.
    const drift = Math.sign(lean || 1) * scene.windKmh * 0.07;
    const { lit, shade } = cloudColours(scene);
    const threshold = 0.5 + (0.5 - scene.cover) * 0.6;
    const base = scene.fall
      ? 0.36 + scene.cover * 0.18
      : 0.45 + scene.cover * 0.35;
    const weight = (y: number): number =>
      1 - smooth(base, base + 0.32, y / skyPx);
    const density = (x: number, y: number): number =>
      fbm((x - drift * t) * 0.085, y * 0.22 + t * 0.015);
    const clearing = 1 - smooth(0.6, 0.85, scene.cover);
    const body = moonAt ?? sunAt;
    const night = scene.sun.elevation < -6;
    // An overcast sky is one deck from overhead to the horizon, with rolls
    // that crowd together into haze as they recede.
    const overcast = overcastOf(scene);
    // Rain and snow fall from thick cloud, whatever the cover: the moon
    // glows through it as little as through a whole deck.
    const thick = Math.max(overcast, scene.fall ? 0.85 : 0);
    const deck = night ? 0.95 : 0.98;
    const dusk = 1 - smooth(4, 10, scene.sun.elevation);
    const dark = 1 - smooth(-8, -3, scene.sun.elevation);
    // A full moon lights the deck more than a crescent.
    const moonLight = scene.moon
      ? (1 - Math.cos(2 * Math.PI * scene.moon.phase)) / 2
      : 0;
    // Seen from below, rows further down are further away: the rolls
    // crowd together towards the horizon and drift more slowly there.
    // Broad and soft, as the finer octaves read as specks at this size.
    const rolls = (x: number, y: number): number => {
      const depth = 1 / (1.12 - y / skyPx);
      const u = ((x - (drift * t) / depth) * 0.9) / skyPx + 31;
      const v = depth * 1.4 + 7;
      return 0.7 * noise(u, v) + 0.3 * noise(u * 2.03, v * 2.03);
    };
    const cloudAlpha = new Float32Array(w * skyPx);
    for (let y = 0; y < skyPx; y++)
      for (let x = 0; x < w; x++) {
        let alpha = 0;
        for (const [ox, oy] of [
          [0.25, 0.25],
          [0.75, 0.25],
          [0.25, 0.75],
          [0.75, 0.75],
        ] as const)
          alpha +=
            smooth(threshold, threshold + 0.12, density(x + ox, y + oy)) / 4;
        alpha *= (night ? 0.85 : 0.97) * weight(y + 0.5);
        alpha += (deck - alpha) * overcast;
        if (body)
          alpha *=
            1 -
            0.8 *
              clearing *
              clamp(
                1.6 -
                  Math.hypot(x + 0.5 - body[0], y + 0.5 - body[1]) / (h * 0.5)
              );
        if (alpha <= 0) continue;
        const above = density(x + 0.5, y - 1.5) * weight(y - 1.5);
        let shading = clamp((above - threshold) * 3.2) * 0.85;
        const far = smooth(0.55, 1, (y + 0.5) / skyPx);
        if (overcast > 0) {
          const roll =
            0.15 + 0.65 * smooth(0.32, 0.72, rolls(x + 0.5, y + 0.5));
          shading += (roll + (0.42 - roll) * far - shading) * overcast;
        }
        let colour = mix(lit, shade, shading);
        // Light through the cloud: a bright patch round the moon, but under
        // a whole deck only a faint lightening, strongest where it is thin.
        const through = (at: readonly [number, number], reach: number) =>
          clamp(1 - Math.hypot(x + 0.5 - at[0], y + 0.5 - at[1]) / reach) ** 2 *
          (1 - 0.6 * overcast * shading);
        if (moonAt)
          colour = mix(
            colour,
            hex(0xc9d0ea),
            through(moonAt, h * (1.4 + thick)) *
              0.7 *
              (1 - thick * (0.8 - 0.3 * moonLight))
          );
        // The sun only lightens the deck by day; low down, it warms the
        // far edge, where the deck may end.
        if (sunAt && overcast > 0)
          colour = add(
            colour,
            mix(hex(0x1e1d1a), hex(0x8a4420), dusk),
            through(sunAt, h * 2) * overcast * (1 - dusk + dusk * far)
          );
        // Under a night deck, the lights below glow on its far edge.
        if (overcast > 0 && dark > 0)
          colour = add(colour, hex(0x3b2f26), far * 0.5 * overcast * dark);
        set(x, y, mix(at(x, y), colour, alpha));
        cloudAlpha[y * w + x] = alpha;
      }

    // Fog: banks drifting slowly, thicker near the ground.
    if (scene.fog > 0) {
      const colour = mix(
        hex(0x2b2f38),
        hex(0xc3c8cd),
        smooth(-6, 6, scene.sun.elevation)
      );
      const fogDrift = 0.6 + scene.windKmh * 0.04;
      for (let y = 0; y < skyPx; y++)
        for (let x = 0; x < w; x++) {
          const band = fbm((x - fogDrift * t) * 0.05, y * 0.45 + 40);
          const low = smooth(0.1, 0.95, y / skyPx);
          set(
            x,
            y,
            mix(
              at(x, y),
              colour,
              scene.fog * (0.3 + 0.5 * band) * (0.3 + 0.7 * low)
            )
          );
        }
    }

    // Lightning lights everything for a moment.
    if (flash > 0.01) {
      const white = hex(0xd9e2f2);
      for (let y = 0; y < 2 * h; y++)
        for (let x = 0; x < w; x++)
          set(x, y, mix(at(x, y), white, flash * (y < skyPx ? 0.55 : 0.25)));
      const a = t - (this.bolt?.start ?? 0);
      if (a < 0.2 || (a > 0.27 && a < 0.34))
        for (const [bx, by] of this.bolt?.path ?? []) {
          if (bx < 0 || bx >= w) continue;
          set(bx, by, hex(0xfffbe6));
          if (bx + 1 < w)
            set(bx + 1, by, mix(at(bx + 1, by), hex(0xfffbe6), 0.35));
        }
    }

    // Characters over the pixels.
    const glyphs = new Map<number, { ch: string; fg: Rgb }>();
    const cellBg = (row: number, x: number): Rgb =>
      mix(at(x, 2 * row), at(x, 2 * row + 1), 0.5);
    // Rain and snow come out of the middle of the cloud deck, fading in over
    // a few pixels, so there is no hard line where they start.
    const fallTop = skyPx * base * 0.45;
    const fadeIn = (y: number): number => smooth(fallTop - 1, fallTop + 2.5, y);
    const fall = scene.fall;
    // Far drops first, so near ones are drawn over them.
    const ordered = [...this.drops].sort(
      (a, b) => Number(a.near) - Number(b.near)
    );
    if (fall && fall.kind !== 'snow') {
      const streak = lean < -0.25 ? '/' : lean > 0.25 ? '\\' : '|';
      for (const d of ordered) {
        const col = Math.floor(d.x);
        const head = Math.floor(d.y);
        const fade = fadeIn(head);
        if (col < 0 || col >= w || head < 0 || head >= skyPx || fade < 0.05)
          continue;
        const row = head >> 1;
        const bg = cellBg(row, col);
        if (d.pellet) {
          const ch = fall.hail ? 'o' : head % 2 === 1 ? '.' : '·';
          glyphs.set(row * w + col, {
            ch,
            fg: mix(bg, ICE, 0.95 * d.shade * fade),
          });
          continue;
        }
        // Dark streaks on a bright sky, light ones on a dark one, blended so
        // a drop never jumps from one to the other.
        let fg = mix(RAIN_LIGHT, RAIN_DARK, smooth(0.3, 0.55, luminance(bg)));
        fg = mix(fg, WHITE, flash * 0.5);
        const strength =
          (d.near ? 1 : 0.45) *
          d.shade *
          fade *
          (fall.kind === 'drizzle' ? 0.8 : 1);
        const colour = mix(bg, fg, strength);
        if (fall.kind === 'drizzle') {
          glyphs.set(row * w + col, {
            ch: head % 2 === 1 ? '.' : "'",
            fg: colour,
          });
          continue;
        }
        // A streak two pixels long: one whole cell, or the ends of two.
        const tail = head - 1;
        if (tail >= 0 && tail % 2 === 0)
          glyphs.set((tail >> 1) * w + col, { ch: streak, fg: colour });
        else {
          if (tail >= 0)
            glyphs.set((tail >> 1) * w + col, { ch: '.', fg: colour });
          glyphs.set(row * w + col, { ch: "'", fg: colour });
        }
      }
      for (const s of this.splashes)
        glyphs.set((h - 1) * w + s.x, {
          ch: s.age < 0.08 ? '.' : ',',
          fg: mix(cellBg(h - 1, s.x), RAIN_LIGHT, 0.8),
        });
    } else if (fall) {
      for (const d of ordered) {
        const head = Math.floor(d.y);
        const col = Math.floor(this.swayX(d));
        const fade = fadeIn(head);
        if (head < 0 || head >= skyPx || col < 0 || col >= w || fade < 0.05)
          continue;
        const row = head >> 1;
        const ch = d.near && d.shade > 0.93 ? '*' : head % 2 === 1 ? '.' : '·';
        glyphs.set(row * w + col, {
          ch,
          fg: mix(
            cellBg(row, col),
            SNOW,
            (d.near ? 0.95 : 0.4) * d.shade * fade
          ),
        });
      }
    }

    // Wisps of fog: short, faint dashes drifting through the lower sky,
    // on every other row.
    if (scene.fog > 0) {
      const fogDrift = (0.6 + scene.windKmh * 0.04) * 1.6;
      for (let row = Math.floor(h * 0.35); row < h - 1; row += 2)
        for (let x = 0; x < w; x++) {
          if (glyphs.has(row * w + x)) continue;
          const v = noise((x - fogDrift * t) * 0.32, row * 3.7 + 11);
          const strength = smooth(0.74, 0.92, v) * 0.35 * scene.fog;
          if (strength < 0.05) continue;
          glyphs.set(row * w + x, {
            ch: '-',
            fg: mix(cellBg(row, x), WHITE, strength),
          });
        }
    }

    // Stars twinkle, each at its own pace, where nothing covers them.
    for (const star of this.stars) {
      const col = Math.floor(star.x);
      const y = Math.floor(star.y);
      const row = y >> 1;
      if ((cloudAlpha[y * w + col] ?? 1) > 0.3 || glyphs.has(row * w + col))
        continue;
      if (
        moonAt &&
        Math.hypot(star.x - moonAt[0], star.y - moonAt[1]) < moonRadius * 1.6
      )
        continue;
      const b =
        0.25 +
        0.75 *
          (0.5 +
            0.5 * Math.sin(t * ((2 * Math.PI) / star.period) + star.phase)) **
            2;
      glyphs.set(row * w + col, {
        ch: '·',
        fg: mix(cellBg(row, col), STAR, b),
      });
    }

    return Array.from({ length: h }, (_, row) =>
      Array.from({ length: w }, (_, x) =>
        toCell(at(x, 2 * row), at(x, 2 * row + 1), glyphs.get(row * w + x))
      )
    );
  }
}

/** Halves further apart than this don't take a character: see toCell. */
export const GLYPH_CONTRAST = 60;

/**
 * One cell from its two pixels and the character over them, if any. A
 * character has one background for the whole cell, so it is left out where
 * the halves differ a lot (a cloud's edge, the moon's rim): flattening such
 * a cell for a frame, as a drop passes, would make it flicker.
 */
export function toCell(
  top: Rgb,
  bottom: Rgb,
  glyph?: { readonly ch: string; readonly fg: Rgb }
): SkyCell {
  const upper = quantise(top);
  const lower = quantise(bottom);
  const apart = contrast(upper, lower);
  if (glyph && apart <= GLYPH_CONTRAST)
    return {
      ch: glyph.ch,
      fg: quantise(glyph.fg),
      bg: quantise(mix(upper, lower, 0.5)),
    };
  if (apart === 0) return { ch: ' ', fg: upper, bg: upper };
  return { ch: '▀', fg: upper, bg: lower };
}

/** The sky after it has had time to fill with rain: the still picture. */
export function warmSky(
  scene: SkyScene,
  seed: number,
  width: number,
  height: number
): Sky {
  const sky = new Sky(scene, seed, width, height);
  const steps = Math.round(SKY_WARM_UP * SKY_FPS);
  for (let i = 0; i < steps; i++) sky.advance(1 / SKY_FPS);
  return sky;
}

// ------------------------------------------------------------ to text

/** CIELAB, where distances follow what the eye sees. */
function lab([r, g, b]: Rgb): Rgb {
  const linear = (v: number): number => {
    const c = v / 255;
    return c <= 0.040_45 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)];
  const f = (t: number): number =>
    t > 0.008_856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((0.4124 * lr + 0.3576 * lg + 0.1805 * lb) / 0.950_47);
  const y = f(0.2126 * lr + 0.7152 * lg + 0.0722 * lb);
  const z = f((0.0193 * lr + 0.1192 * lg + 0.9505 * lb) / 1.088_83);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/**
 * The nearest of the 256 colours: the 6 × 6 × 6 cube or the grey ramp,
 * whichever looks closer. By plain RGB distance a cloudy sky's bluish
 * greys go teal or lavender.
 */
export function ansi256([r, g, b]: Rgb): number {
  const step = (v: number): number =>
    v < 48 ? 0 : v < 115 ? 1 : Math.min(5, Math.floor((v - 35) / 40));
  const level = (i: number): number => (i === 0 ? 0 : 55 + i * 40);
  const [cr, cg, cb] = [step(r), step(g), step(b)];
  const cube: Rgb = [level(cr), level(cg), level(cb)];
  const average = (r + g + b) / 3;
  const greyIndex = Math.max(0, Math.min(23, Math.round((average - 8) / 10)));
  const grey = 8 + greyIndex * 10;
  const target = lab([r, g, b]);
  const distance = (c: Rgb): number => {
    const [l, a, bb] = lab(c);
    return (l - target[0]) ** 2 + (a - target[1]) ** 2 + (bb - target[2]) ** 2;
  };
  return distance([grey, grey, grey]) < distance(cube)
    ? 232 + greyIndex
    : 16 + 36 * cr + 6 * cg + cb;
}

const ESC = '\u001b[';
export const RESET = `${ESC}0m`;

const colourCode = (c: Rgb, level: ColorLevel, ground: 38 | 48): string =>
  level >= 3
    ? `${ESC}${ground};2;${Math.round(c[0])};${Math.round(c[1])};${Math.round(c[2])}m`
    : `${ESC}${ground};5;${ansi256(c)}m`;

/** The escape codes that colour a cell, at 256 colours or truecolor. */
export function cellStyle(cell: SkyCell, level: ColorLevel): string {
  const bg = colourCode(cell.bg, level, 48);
  return cell.ch === ' ' ? bg : `${colourCode(cell.fg, level, 38)}${bg}`;
}

/** A row of cells as text: codes only where they change, reset at the end. */
export function cellsToText(
  row: readonly SkyCell[],
  level: ColorLevel
): string {
  let out = '';
  let last = '';
  for (const cell of row) {
    const style = cellStyle(cell, level);
    if (style !== last) out += style;
    last = style;
    out += cell.ch;
  }
  return `${out}${RESET}`;
}

/** A sky for a report, warmed up: its picture is the still one. */
export function skyFor(
  report: WeatherReport,
  width: number,
  height: number
): Sky | null {
  const scene = skyScene(report);
  return scene ? warmSky(scene, skySeed(report), width, height) : null;
}

/** The sky's cells as lines of text. */
export const skyText = (
  cells: readonly (readonly SkyCell[])[],
  level: ColorLevel
): string[] => cells.map(row => cellsToText(row, level));
