import { describe, expect, it } from 'vitest';
import {
  contrast,
  type Rgb,
  xterm256,
} from '../../../src/renderers/ansi256.ts';
import {
  type ArtRole,
  createPaint,
  LIGHT_BACKGROUND,
  temperatureRgb,
  toCelsius,
  type UvLevel,
} from '../../../src/renderers/paint.ts';

describe('temperatureRgb', () => {
  it('clamps to the ends of the scale', () => {
    expect(temperatureRgb(-60)).toEqual(temperatureRgb(-20));
    expect(temperatureRgb(60)).toEqual(temperatureRgb(35));
  });

  it('interpolates between stops', () => {
    expect(temperatureRgb(15)).toEqual([90, 200, 110]);
    expect(temperatureRgb(18.5)).toEqual([153, 195, 85]);
  });

  it('warms up monotonically in the red channel from mild to hot', () => {
    const reds = [15, 20, 25, 30, 35].map(c => temperatureRgb(c)[0]);
    expect(reds).toEqual([...reds].sort((a, b) => a - b));
  });
});

describe('createPaint', () => {
  it('adds nothing at level 0', () => {
    const paint = createPaint(0);
    expect(
      paint.bold('x') +
        paint.temperature(30, 'metric', 'y') +
        paint.rain(90, 'z')
    ).toBe('xyz');
  });

  it('downgrades truecolor to the terminal level', () => {
    const ESC = '\u001b[';
    expect(createPaint(3).temperature(30, 'metric', 'x')).toContain(
      `${ESC}38;2;`
    );
    expect(createPaint(2).temperature(30, 'metric', 'x')).toContain(
      `${ESC}38;5;`
    );
    // 16 colours: a bright foreground code (90–97).
    expect(createPaint(1).temperature(30, 'metric', 'x')).toContain(`${ESC}9`);
  });

  it('colours imperial temperatures on the same scale', () => {
    const paint = createPaint(3);
    expect(paint.temperature(86, 'imperial', 'x')).toBe(
      paint.temperature(30, 'metric', 'x')
    );
    expect(toCelsius(212, 'imperial')).toBe(100);
  });

  it('only colours likely rain strongly', () => {
    const paint = createPaint(3);
    expect(paint.rain(10, 'x')).toBe(paint.dim('x'));
    expect(paint.rain(70, 'x')).not.toBe(paint.rain(40, 'x'));
  });

  it('keeps every picture colour visible and apart at 16 and 256 colours', () => {
    const roles = [
      'sun',
      'moon',
      'star',
      'cloud',
      'cloudDark',
      'rain',
      'snow',
      'bolt',
      'fog',
    ] as const;
    const sgr = (level: 1 | 2, role: (typeof roles)[number]) =>
      /\[([\d;]+)m/.exec(createPaint(level).art(role, 'x'))?.[1];
    for (const role of roles) {
      // 30 is black: invisible on a dark terminal.
      expect(sgr(1, role), role).not.toBe('30');
    }
    // The distant cloud is never mistaken for rain, and adds depth at 256.
    expect(sgr(1, 'cloudDark')).not.toBe(sgr(1, 'rain'));
    expect(sgr(2, 'cloudDark')).not.toBe(sgr(2, 'cloud'));
  });
});

describe('the light theme', () => {
  const ROLES: readonly ArtRole[] = [
    'sun',
    'moon',
    'star',
    'cloud',
    'cloudDark',
    'rain',
    'snow',
    'bolt',
    'fog',
  ];
  const UV: readonly UvLevel[] = [
    'low',
    'moderate',
    'high',
    'veryHigh',
    'extreme',
  ];
  const WHITE: Rgb = [255, 255, 255];

  /** The colour a terminal shows for painted text, at 256 colours or more. */
  const shown = (painted: string): Rgb => {
    const rgb = /\[38;2;(\d+);(\d+);(\d+)m/.exec(painted);
    if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
    const code = /\[38;5;(\d+)m/.exec(painted);
    if (code) return xterm256(Number(code[1]));
    throw new Error(`no colour in ${JSON.stringify(painted)}`);
  };
  /** Everything coloured as text: temperatures, UV, air and pollen, rain. */
  const texts = (level: 1 | 2 | 3): [string, string][] => {
    const paint = createPaint(level, 'light');
    return [
      ...Array.from({ length: 361 }, (_, i): [string, string] => {
        const celsius = -40 + i / 4;
        return [`${celsius} °C`, paint.temperature(celsius, 'metric', 'x')];
      }),
      ...UV.map((uv): [string, string] => [`UV ${uv}`, paint.uv(uv, 'x')]),
      ...[0, 1, 2, 3, 4, 5].map((rank): [string, string] => [
        `severity ${rank}`,
        paint.severity(rank, 'x'),
      ]),
      ...[30, 60].map((chance): [string, string] => [
        `rain ${chance} %`,
        paint.rain(chance, 'x'),
      ]),
    ];
  };

  it.each([3, 2] as const)(
    'keeps text at 4.5:1 on white and Solarized Light (level %i)',
    level => {
      for (const [what, painted] of texts(level)) {
        const colour = shown(painted);
        expect(contrast(colour, WHITE), what).toBeGreaterThanOrEqual(4.5);
        expect(contrast(colour, LIGHT_BACKGROUND), what).toBeGreaterThanOrEqual(
          4.5
        );
      }
    }
  );

  it.each([3, 2] as const)(
    'keeps the picture at 3:1 on white and Solarized Light (level %i)',
    level => {
      const paint = createPaint(level, 'light');
      for (const role of ROLES) {
        const colour = shown(paint.art(role, 'x'));
        expect(contrast(colour, WHITE), role).toBeGreaterThanOrEqual(3);
        expect(contrast(colour, LIGHT_BACKGROUND), role).toBeGreaterThanOrEqual(
          3
        );
      }
    }
  );

  it('keeps to black, red, blue and magenta at 16 colours', () => {
    const paint = createPaint(1, 'light');
    const painted = [
      ...texts(1),
      ...ROLES.map((role): [string, string] => [role, paint.art(role, 'x')]),
    ];
    // White, green, yellow, cyan and the bright colours are pale on many
    // light themes: xterm's cyan is 2:1 on its white background.
    for (const [what, text] of painted) {
      expect(text.startsWith('\u001b['), what).toBe(true);
      expect(text.slice(2), what).toMatch(/^3[0145]m/);
    }
  });

  it.each([3, 2] as const)('keeps the steps apart (level %i)', level => {
    const paint = createPaint(level, 'light');
    const distinct = (painted: string[]): number =>
      new Set(painted.map(text => shown(text).join(','))).size;
    expect(
      distinct(
        [-20, -5, 5, 15, 22, 28, 35].map(c =>
          paint.temperature(c, 'metric', 'x')
        )
      )
    ).toBe(7);
    expect(distinct(UV.map(uv => paint.uv(uv, 'x')))).toBe(5);
    expect(
      distinct([0, 1, 2, 3, 4, 5].map(rank => paint.severity(rank, 'x')))
    ).toBe(6);
    expect(paint.rain(60, 'x')).not.toBe(paint.rain(30, 'x'));
    expect(paint.art('cloudDark', 'x')).not.toBe(paint.art('cloud', 'x'));
  });

  it('runs cold to hot like the dark one', () => {
    expect(temperatureRgb(-60, 'light')).toEqual(temperatureRgb(-20, 'light'));
    expect(temperatureRgb(60, 'light')).toEqual(temperatureRgb(35, 'light'));
    expect(temperatureRgb(15, 'light')).not.toEqual(temperatureRgb(15));
  });

  it('leaves the dark theme as it was', () => {
    for (const level of [1, 2, 3] as const)
      expect(createPaint(level, 'dark').temperature(30, 'metric', 'x')).toBe(
        createPaint(level).temperature(30, 'metric', 'x')
      );
    expect(createPaint(2, 'dark').temperature(30, 'metric', 'x')).toBe(
      '\u001b[38;5;215mx\u001b[39m'
    );
  });
});
