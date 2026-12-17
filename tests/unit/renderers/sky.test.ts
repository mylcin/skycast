import { describe, expect, it } from 'vitest';
import type { WeatherReport } from '../../../src/core/models.ts';
import {
  SIMULATED,
  SIMULATED_CONDITIONS,
  simulate,
} from '../../../src/core/simulate.ts';
import {
  moonPosition,
  sunPosition,
  sunTimesOn,
} from '../../../src/core/sun.ts';
import { ansi256 } from '../../../src/renderers/ansi256.ts';
import {
  cellsToText,
  cellStyle,
  fallLean,
  Sky,
  SKY_FPS,
  skyFor,
  skyScene,
  skySeed,
  skyText,
  type SkyCell,
  type SkyScene,
  toCell,
  GLYPH_CONTRAST,
  warmSky,
} from '../../../src/renderers/sky.ts';
import { visibleWidth } from '../../../src/renderers/text.ts';
import { decemberReport, istanbulReport } from '../../helpers/reports.ts';

/** The report with its current conditions changed. */
const withCurrent = (
  report: WeatherReport,
  change: Partial<NonNullable<WeatherReport['current']>>
): WeatherReport => ({
  ...report,
  current: report.current && { ...report.current, ...change },
});

/** A scene with everything calm and clear, by day; change what a test needs. */
const scene = (change: Partial<SkyScene> = {}): SkyScene => ({
  sun: { elevation: 30, x: 0.4 },
  moon: null,
  cover: 0.1,
  windKmh: 5,
  windFrom: 270,
  fall: null,
  storm: false,
  fog: 0,
  groundSnow: 0,
  ...change,
});

const RAIN = { kind: 'rain', amount: 3, hail: false } as const;
const SNOW = { kind: 'snow', amount: 1, hail: false } as const;

const chars = (cells: readonly (readonly SkyCell[])[]): string[] =>
  cells.map(row => row.map(cell => cell.ch).join(''));

const step = (sky: Sky, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds * SKY_FPS); i++)
    sky.advance(1 / SKY_FPS);
};

describe('sun and moon positions', () => {
  const istanbul = { latitude: 41.01, longitude: 28.98 };

  it('puts the summer noon sun high in the south', () => {
    const { elevation, azimuth } = sunPosition(
      Date.parse('2026-06-21T10:00:00Z'),
      istanbul
    );
    // 90° − 41° + 23.4° ≈ 72.4° at solar noon.
    expect(elevation).toBeCloseTo(72.4, 0);
    expect(azimuth).toBeGreaterThan(170);
    expect(azimuth).toBeLessThan(190);
  });

  it('agrees with sunTimes: the December sun sets in the south-west', () => {
    const { sunset } = sunTimesOn('2026-12-14', istanbul, 3 * 3600);
    if (sunset === null) throw new Error('no sunset');
    // 17:38 in Istanbul (UTC+3); sunset is when the disc's top leaves.
    expect(new Date(sunset).toISOString()).toMatch(/^2026-12-14T14:3/);
    const { elevation, azimuth } = sunPosition(sunset, istanbul);
    expect(elevation).toBeCloseTo(-0.83, 0);
    expect(azimuth).toBeGreaterThan(235);
    expect(azimuth).toBeLessThan(245);
  });

  it('finds the moon within its range', () => {
    for (let hour = 0; hour < 48; hour += 5) {
      const { elevation, azimuth } = moonPosition(
        Date.parse('2026-12-14T00:00:00Z') + hour * 3_600_000,
        istanbul
      );
      expect(elevation).toBeGreaterThanOrEqual(-90);
      expect(elevation).toBeLessThanOrEqual(90);
      expect(azimuth).toBeGreaterThanOrEqual(0);
      expect(azimuth).toBeLessThan(360);
    }
  });
});

describe('skyScene', () => {
  it('follows the report’s day or night, with the sun where it is', async () => {
    const report = await istanbulReport();
    const day = skyScene(withCurrent(report, { isDay: true }));
    const night = skyScene(withCurrent(report, { isDay: false }));
    expect(day?.sun.elevation).toBeGreaterThan(0);
    expect(night?.sun.elevation).toBeLessThan(0);
  });

  it('gives a simulated night a night sky, whatever the clock says', async () => {
    const report = await istanbulReport();
    const noon = withCurrent(report, {
      time: '2026-09-27T13:00',
      isDay: true,
    });
    expect(skyScene(noon)?.sun.elevation).toBeGreaterThan(30);
    const night = skyScene(simulate(noon, { night: true }));
    expect(night?.sun.elevation).toBe(-20);
    expect(night?.moon === null || (night?.moon.elevation ?? 0) > -2).toBe(
      true
    );
  });

  it('puts the morning sun on the left and the evening sun on the right', async () => {
    const report = await istanbulReport();
    const at = (time: string): number =>
      skyScene(withCurrent(report, { time, isDay: true }))?.sun.x ?? 0.5;
    expect(at('2026-09-27T08:30')).toBeLessThan(0.4);
    expect(at('2026-09-27T17:30')).toBeGreaterThan(0.6);
  });

  it('faces north in the southern hemisphere: the morning sun on the right', async () => {
    const report = await istanbulReport();
    const south: WeatherReport = {
      ...withCurrent(report, { time: '2026-09-27T08:30', isDay: true }),
      location: { ...report.location, latitude: -33.9, longitude: 18.4 },
      utcOffsetSeconds: 7200,
    };
    expect(skyScene(south)?.sun.x).toBeGreaterThan(0.6);
  });

  it('shows the moon only at night, in the phase the report gives', async () => {
    const report = await decemberReport();
    const night = skyScene(report);
    expect(report.current?.isDay).toBe(false);
    const phase = report.daily[0]?.moon?.phase;
    if (night?.moon) expect(night.moon.phase).toBeCloseTo(phase ?? 0, 5);
    const day = skyScene(withCurrent(report, { isDay: true }));
    expect(day?.moon).toBeNull();
  });

  it('keeps the cloud cover within what the condition allows', async () => {
    const report = await istanbulReport();
    const cover = (code: number, cloudCover: number | null): number =>
      skyScene(withCurrent(report, { weatherCode: code, cloudCover }))?.cover ??
      -1;
    // A reading near the range is pulled in; one far outside it is replaced
    // by the typical cover; no reading gives the typical cover.
    expect(cover(SIMULATED.clear, 40)).toBe(0.3);
    expect(cover(SIMULATED['partly-cloudy'], 100)).toBe(0.45);
    expect(cover(SIMULATED.cloudy, 50)).toBe(0.95);
    expect(cover(SIMULATED.rain, 80)).toBe(0.8);
    expect(cover(SIMULATED.clear, null)).toBe(0.05);
    // Showers leave gaps between their clouds; rain doesn't.
    expect(cover(SIMULATED.showers, 100)).toBe(0.65);
    expect(cover(SIMULATED.showers, 70)).toBe(0.7);
    expect(cover(SIMULATED['snow-showers'], 90)).toBe(0.8);
    expect(cover(SIMULATED.rain, 100)).toBe(1);
  });

  it('takes what falls from the condition and how much from the reading', async () => {
    const report = await istanbulReport();
    const fall = (code: number, precipitation: number | null) =>
      skyScene(withCurrent(report, { weatherCode: code, precipitation }))?.fall;
    expect(fall(SIMULATED.clear, 2)).toBeNull();
    expect(fall(SIMULATED.rain, 3)).toEqual({
      kind: 'rain',
      amount: 3,
      hail: false,
    });
    // No reading, the typical amount; an odd one is kept within reason.
    expect(fall(SIMULATED.rain, 0)?.amount).toBe(2);
    expect(fall(SIMULATED.rain, 40)?.amount).toBe(5);
    expect(fall(SIMULATED.drizzle, null)?.kind).toBe('drizzle');
    expect(fall(SIMULATED['freezing-rain'], null)?.kind).toBe('freezing');
    expect(fall(SIMULATED.snow, null)?.kind).toBe('snow');
    expect(fall(SIMULATED.hail, null)).toMatchObject({
      kind: 'rain',
      hail: true,
    });
  });

  it('converts imperial readings', async () => {
    const report = await istanbulReport('imperial');
    const scene = skyScene(
      withCurrent(report, {
        weatherCode: SIMULATED.rain,
        precipitation: 0.1,
        windSpeed: 25,
      })
    );
    expect(scene?.fall?.amount).toBeCloseTo(2.54, 5);
    expect(scene?.windKmh).toBeCloseTo(40.23, 1);
  });

  it('marks storms, fog and lying snow', async () => {
    const report = await istanbulReport();
    const of = (name: keyof typeof SIMULATED) =>
      skyScene(simulate(report, { simulate: name }));
    expect(of('thunderstorm')?.storm).toBe(true);
    expect(of('rain')?.storm).toBe(false);
    expect(of('fog')?.fog).toBe(1);
    expect(of('heavy-snow')?.groundSnow).toBeGreaterThan(
      of('snow')?.groundSnow ?? 1
    );
    expect(of('rain')?.groundSnow).toBe(0);
  });

  it('is null without current conditions', async () => {
    const report = await istanbulReport();
    expect(skyScene({ ...report, current: null })).toBeNull();
  });

  it('keeps a place’s seed', async () => {
    const report = await istanbulReport();
    expect(skySeed(report)).toBe(
      skySeed(withCurrent(report, { isDay: false }))
    );
  });
});

describe('Sky', () => {
  it('fills the size it is given, for every condition by day and night', async () => {
    const report = await istanbulReport();
    for (const name of SIMULATED_CONDITIONS)
      for (const night of [false, true])
        for (const [width, height] of [
          [30, 8],
          [1, 2],
          [120, 30],
        ] as const) {
          const sky = skyFor(
            simulate(report, { simulate: name, night }),
            width,
            height
          );
          if (!sky) throw new Error('no sky');
          step(sky, 1);
          const cells = sky.draw();
          expect(cells).toHaveLength(height);
          expect(cells.every(row => row.length === width)).toBe(true);
          const flat = cells.flat();
          expect(flat.every(cell => visibleWidth(cell.ch) === 1)).toBe(true);
          // Colours in steps of 4, so slow drifts don't rewrite cells
          // every frame.
          const channels = flat.flatMap(cell => [...cell.fg, ...cell.bg]);
          expect(channels.every(c => c >= 0 && c <= 255 && c % 4 === 0)).toBe(
            true
          );
        }
  });

  it('draws the same for the same scene, seed and steps', () => {
    const a = warmSky(scene({ fall: RAIN, cover: 0.9 }), 7, 30, 8);
    const b = warmSky(scene({ fall: RAIN, cover: 0.9 }), 7, 30, 8);
    step(a, 2);
    step(b, 2);
    expect(a.draw()).toEqual(b.draw());
    const other = warmSky(scene({ fall: RAIN, cover: 0.9 }), 8, 30, 8);
    step(other, 2);
    expect(chars(other.draw())).not.toEqual(chars(a.draw()));
  });

  it('moves the rain on between frames, and leaves a calm sky be', () => {
    const rain = warmSky(scene({ fall: RAIN, cover: 0.9 }), 1, 30, 8);
    const before = chars(rain.draw());
    rain.advance(1 / SKY_FPS);
    expect(chars(rain.draw())).not.toEqual(before);

    const calm = warmSky(scene({ windKmh: 0 }), 1, 30, 8);
    const still = chars(calm.draw());
    calm.advance(1 / SKY_FPS);
    expect(chars(calm.draw())).toEqual(still);
  });

  it('leans rain with the wind', () => {
    const glyphs = (from: number): string =>
      chars(
        warmSky(
          scene({ fall: RAIN, cover: 0.9, windKmh: 40, windFrom: from }),
          3,
          40,
          10
        ).draw()
      ).join('');
    // From the west it falls towards the east, to the right: \.
    expect(glyphs(270)).toContain('\\');
    expect(glyphs(270)).not.toContain('/');
    expect(glyphs(90)).toContain('/');
    expect(fallLean(40, 270)).toBeCloseTo(1, 5);
    expect(fallLean(20, null)).toBe(0);
  });

  it('starts the rain inside the cloud, not at its top', () => {
    const sky = warmSky(scene({ fall: RAIN, cover: 1 }), 2, 40, 10);
    step(sky, 3);
    const [top] = chars(sky.draw());
    expect(top?.replace(/[▀ ]/g, '')).toBe('');
  });

  it('draws drizzle, sleet, hail and snow with their own characters', () => {
    const drawn = (fall: SkyScene['fall'], storm = false): string =>
      chars(
        warmSky(scene({ fall, cover: 0.95, storm }), 5, 60, 12).draw()
      ).join('');
    expect(drawn({ kind: 'drizzle', amount: 0.5, hail: false })).not.toMatch(
      /[|/\\]/
    );
    expect(drawn({ kind: 'freezing', amount: 2, hail: false })).toMatch(/[·.]/);
    expect(drawn({ kind: 'rain', amount: 6, hail: true }, true)).toContain('o');
    expect(drawn(SNOW)).toMatch(/[*·]/);
  });

  it('lets snow pile up on the ground', () => {
    const sky = warmSky(scene({ fall: { ...SNOW, amount: 3 } }), 4, 30, 6);
    const ground = (): number =>
      (sky.draw()[5] ?? []).reduce((sum, cell) => sum + cell.fg[0], 0);
    const before = ground();
    step(sky, 20);
    expect(ground()).toBeGreaterThan(before);
  });

  it('hides the sun’s disc under overcast, leaving its glow', () => {
    // The disc is a warm near-white; clouds are cool, however bright.
    const disc = (cover: number): number =>
      warmSky(scene({ cover }), 1, 30, 8)
        .draw()
        .flat()
        .filter(({ fg: [r, g, b] }) => r >= 236 && g >= 224 && r - b >= 30)
        .length;
    expect(disc(0)).toBeGreaterThan(4);
    expect(disc(1)).toBe(0);
  });

  /** The sky's pixels, without the ground row. */
  const skyPixels = (change: Partial<SkyScene>): SkyCell['fg'][] =>
    warmSky(scene(change), 7, 30, 8)
      .draw()
      .slice(0, 7)
      .flatMap(row =>
        row.flatMap(cell =>
          cell.ch === '▀' ? [cell.fg, cell.bg] : [cell.bg, cell.bg]
        )
      );
  const brightest = (pixels: SkyCell['fg'][]): number =>
    Math.max(
      ...pixels.map(([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b)
    );

  it('draws an overcast sky as one grey deck, with no blue showing', () => {
    const chroma = (pixels: SkyCell['fg'][]): number =>
      Math.max(...pixels.map(c => Math.max(...c) - Math.min(...c)));
    expect(chroma(skyPixels({ cover: 1 }))).toBeLessThanOrEqual(24);
    expect(chroma(skyPixels({ cover: 0.45 }))).toBeGreaterThan(60);
  });

  it('lets the moon only lighten an overcast night a little', () => {
    const night = { elevation: -25, x: 0.5 };
    const moon = { elevation: 30, x: 0.5, phase: 0.5 };
    const dark = brightest(skyPixels({ cover: 1, sun: night }));
    const behind = brightest(skyPixels({ cover: 1, sun: night, moon }));
    const out = brightest(skyPixels({ cover: 0.45, sun: night, moon }));
    expect(behind).toBeGreaterThan(dark);
    expect(behind).toBeLessThan(0.45 * 255);
    expect(out).toBeGreaterThan(0.8 * 255);
  });

  it('shows stars only on a clear night', () => {
    const stars = (s: SkyScene): number =>
      chars(warmSky(s, 9, 60, 12).draw())
        .join('')
        .split('·').length - 1;
    const night = { elevation: -25, x: 0.5 };
    expect(stars(scene({ sun: night, cover: 0 }))).toBeGreaterThan(5);
    expect(stars(scene({ cover: 0 }))).toBe(0);
    expect(stars(scene({ sun: night, cover: 1 }))).toBeLessThan(3);
  });

  it('flashes in a storm, after the still picture, and never otherwise', () => {
    const lightest = (sky: Sky): number =>
      Math.max(
        ...sky
          .draw()
          .flat()
          .map(cell => cell.bg[0])
      );
    const storm = warmSky(
      scene({ storm: true, fall: RAIN, cover: 1 }),
      3,
      30,
      8
    );
    const still = lightest(storm);
    let flashed = 0;
    for (let i = 0; i < SKY_FPS * 4; i++) {
      storm.advance(1 / SKY_FPS);
      flashed = Math.max(flashed, lightest(storm));
    }
    expect(flashed).toBeGreaterThan(still + 60);

    const rain = warmSky(scene({ fall: RAIN, cover: 1 }), 3, 30, 8);
    const calm = lightest(rain);
    for (let i = 0; i < SKY_FPS * 4; i++) {
      rain.advance(1 / SKY_FPS);
      expect(lightest(rain)).toBeLessThan(calm + 20);
    }
  });

  it('never puts a character on a cell whose two halves differ much', () => {
    const drop = { ch: '/', fg: [200, 210, 230] as const };
    // A cloud's edge: the drop would flatten the cell for a frame.
    expect(toCell([240, 240, 240], [40, 60, 88], drop)).toEqual({
      ch: '▀',
      fg: [240, 240, 240],
      bg: [40, 60, 88],
    });
    // Open sky: the drop is drawn over the mean of the two halves.
    expect(toCell([100, 120, 140], [108, 128, 140], drop)).toEqual({
      ch: '/',
      fg: [200, 212, 232],
      bg: [104, 124, 140],
    });
    // One colour all over: a space.
    expect(toCell([10, 20, 30], [10, 20, 30])).toMatchObject({ ch: ' ' });
    expect(GLYPH_CONTRAST).toBe(60);
  });

  it('relays itself out on a resize, from wide to narrow and back', () => {
    // Splashes and bolts from a wider sky once landed outside a narrower one.
    const sky = warmSky(
      scene({ fall: { ...RAIN, amount: 8 }, storm: true, cover: 1 }),
      6,
      120,
      30
    );
    step(sky, 2);
    sky.resize(30, 8);
    expect(() => {
      sky.draw();
      step(sky, 1);
      sky.draw();
    }).not.toThrow();
    expect(sky.draw()).toHaveLength(8);
    sky.resize(120, 30);
    expect(sky.draw()[29]).toHaveLength(120);
  });

  it('changes the weather in place, keeping the drops when it can', () => {
    const sky = warmSky(scene({ fall: RAIN, cover: 0.9 }), 2, 30, 8);
    const before = chars(sky.draw());
    sky.setScene(scene({ fall: { ...RAIN, amount: 3.5 }, cover: 0.9 }));
    // Same drops, same places: only colours could differ.
    expect(chars(sky.draw())).toEqual(before);
    sky.setScene(scene({ fall: SNOW, cover: 0.9 }));
    expect(chars(sky.draw()).join('')).not.toMatch(/[|/\\']/);
  });

  it('keeps its clock', () => {
    const sky = new Sky(scene(), 1, 10, 4);
    sky.advance(0.25);
    sky.advance(0.25);
    expect(sky.clock).toBe(0.5);
  });
});

describe('the sky as text', () => {
  const cells: SkyCell[] = [
    { ch: '▀', fg: [40, 80, 120], bg: [0, 0, 0] },
    { ch: '▀', fg: [40, 80, 120], bg: [0, 0, 0] },
    { ch: ' ', fg: [9, 9, 9], bg: [200, 200, 200] },
    { ch: '/', fg: [252, 252, 252], bg: [200, 200, 200] },
  ];

  it('writes truecolor codes only where they change, and resets', () => {
    expect(cellsToText(cells, 3)).toBe(
      '\u001b[38;2;40;80;120m\u001b[48;2;0;0;0m▀▀' +
        '\u001b[48;2;200;200;200m ' +
        '\u001b[38;2;252;252;252m\u001b[48;2;200;200;200m/' +
        '\u001b[0m'
    );
  });

  it('gives a space only its background', () => {
    const [, , space] = cells;
    if (!space) throw new Error('no cell');
    expect(cellStyle(space, 3)).toBe('\u001b[48;2;200;200;200m');
  });

  it('falls back to the 256 colours', () => {
    expect(cellsToText(cells.slice(0, 1), 2)).toBe(
      `\u001b[38;5;${ansi256([40, 80, 120])}m\u001b[48;5;16m▀\u001b[0m`
    );
    expect(ansi256([0, 0, 0])).toBe(16);
    expect(ansi256([255, 255, 255])).toBe(231);
    expect(ansi256([255, 0, 0])).toBe(196);
    expect(ansi256([128, 128, 128])).toBe(244);
    expect(ansi256([0, 95, 175])).toBe(25);
  });

  it('keeps the greys of a cloudy sky grey at 256 colours', () => {
    // The nearest cube colour by RGB distance is teal or lavender, the
    // bands old Terminal.app showed in an overcast sky.
    const grey = (c: readonly [number, number, number]): boolean =>
      ansi256(c) >= 232;
    expect(grey([154, 166, 190])).toBe(true);
    expect(grey([160, 168, 184])).toBe(true);
    expect(grey([58, 63, 75])).toBe(true);
    // A blue sky stays blue.
    expect(grey([42, 100, 168])).toBe(false);
    expect(grey([155, 197, 234])).toBe(false);
  });

  it('makes lines as wide as the sky', async () => {
    const report = await istanbulReport();
    const sky = skyFor(report, 30, 8);
    if (!sky) throw new Error('no sky');
    const lines = skyText(sky.draw(), 3);
    expect(lines).toHaveLength(8);
    for (const line of lines) {
      expect(visibleWidth(line)).toBe(30);
      expect(line.endsWith('\u001b[0m')).toBe(true);
    }
  });
});
