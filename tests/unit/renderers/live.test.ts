import { describe, expect, it } from 'vitest';
import { SIMULATED, SIMULATED_CONDITIONS } from '../../../src/core/simulate.ts';
import { simulate } from '../../../src/core/simulate.ts';
import {
  liveCells,
  liveScene,
  livePanel,
  PANEL_HEIGHT,
  windLean,
  type SceneOptions,
} from '../../../src/renderers/live.ts';
import { visibleWidth } from '../../../src/renderers/text.ts';
import { context, istanbulReport } from '../../helpers/reports.ts';

const scene = (adjust: Partial<SceneOptions> = {}) =>
  liveScene({
    width: 40,
    height: 12,
    frame: 0,
    seed: 0,
    code: 63,
    isDay: true,
    lean: 0,
    ...adjust,
  });

describe('windLean', () => {
  it('leans with the wind, fully from 40 km/h', () => {
    // From the west, blowing east: rightwards.
    expect(windLean(40, 270)).toBe(1);
    expect(windLean(80, 90)).toBe(-1);
    expect(windLean(20, 270)).toBe(0.5);
    expect(windLean(30, 0)).toBe(-0);
    expect(windLean(30, null)).toBe(0);
  });
});

describe('liveScene', () => {
  it('fills the size it is given, with a role for every mark', () => {
    for (const name of SIMULATED_CONDITIONS)
      for (const isDay of [true, false])
        for (const frame of [0, 5, 7, 13]) {
          const { lines, mask } = scene({
            code: SIMULATED[name],
            isDay,
            frame,
            seed: 11,
            lean: 0.6,
          });
          expect(lines).toHaveLength(12);
          for (const [y, line] of lines.entries()) {
            expect(line).toHaveLength(40);
            for (let x = 0; x < 40; x++)
              expect(line[x] === ' ').toBe(mask[y]?.[x] === ' ');
          }
        }
    expect(scene({ height: 0 }).lines).toEqual([]);
  });

  it('is the same for the same frame and seed, and moves between frames', () => {
    expect(scene({ frame: 3, seed: 5 })).toEqual(scene({ frame: 3, seed: 5 }));
    expect(scene({ frame: 3 })).not.toEqual(scene({ frame: 4 }));
    expect(scene({ seed: 1 })).not.toEqual(scene({ seed: 2 }));
  });

  it('slants rain with the wind and keeps snow upright', () => {
    const drops = (lean: number, code = 63) =>
      new Set(
        scene({ lean, code })
          .lines.join('')
          .replace(/[ .()_-]/g, '')
      );
    expect(drops(0.8)).toContain('\\');
    expect(drops(-0.8)).toContain('/');
    expect(drops(0)).toContain('|');
    expect(drops(0.8, 73)).toEqual(new Set(['*']));
  });

  it('lights the storm up on flash frames only', () => {
    const lit = scene({ code: 95, frame: 5 });
    expect(lit.mask.join('')).toContain('l');
    expect(lit.mask.join('')).not.toMatch(/[cC]/);
    expect(scene({ code: 95, frame: 6 }).mask.join('')).not.toContain('l');
  });

  it.each([
    ['rain', { code: 63, lean: 0.5 }],
    ['thunderstorm flash', { code: 95, frame: 7 }],
    ['clear night', { code: 0, isDay: false, frame: 4 }],
    ['partly cloudy', { code: 2, frame: 10 }],
    ['fog', { code: 45, frame: 4 }],
    ['snow', { code: 73, frame: 9 }],
  ] as const)('%s', (_name, options) => {
    expect(scene(options).lines.join('\n')).toMatchSnapshot();
  });
});

/** The screen's lines, the sky's cells joined. */
const liveScreen = (...args: Parameters<typeof liveCells>): string[] => {
  const { sky, panel } = liveCells(...args);
  return [...sky.map(row => row.join('')), ...panel];
};

describe('liveCells', () => {
  it('stacks the sky over the panel, every line inside the width', async () => {
    const report = await istanbulReport();
    const ctx = context({ width: 60 });
    const lines = liveScreen(report, ctx, { frame: 2, seed: 0, height: 18 });
    expect(lines).toHaveLength(18);
    for (const line of lines)
      expect(visibleWidth(line)).toBeLessThanOrEqual(60);
    expect(lines.slice(-PANEL_HEIGHT).join('\n')).toMatchSnapshot();
  });

  it('asks for a bigger window when there is no room', async () => {
    const report = await istanbulReport();
    expect(
      liveScreen(report, context({ width: 20 }), {
        frame: 0,
        seed: 0,
        height: 20,
      })
    ).toEqual(['Make the window big…']);
    expect(
      liveScreen(report, context({ width: 60 }), {
        frame: 0,
        seed: 0,
        height: 5,
      })
    ).toEqual(['Make the window bigger.']);
  });

  it('says when the data is old, in Turkish too', async () => {
    const report = await istanbulReport('metric', 'tr');
    const stale = {
      ...report,
      freshness: { ...report.freshness, stale: true },
    };
    const panel = livePanel(stale, context({ width: 70, lang: 'tr' }));
    expect(panel.at(-1)).toMatch(/^çevrimdışı · \d\d:\d\d verisi/);
    expect(panel[1]).toMatch(/q çıkış$/);
  });

  it('copes without current conditions or a picture-less width', async () => {
    const report = await istanbulReport();
    const none = { ...report, current: null };
    const lines = liveScreen(none, context({ width: 40 }), {
      frame: 0,
      seed: 0,
      height: 10,
    });
    expect(lines).toHaveLength(10);
    expect(lines.join('\n')).toContain('No data');
    const night = simulate(report, { simulate: 'clear', night: true });
    const imperial = await istanbulReport('imperial');
    for (const shown of [night, imperial])
      expect(
        liveScreen(shown, context({ width: 40, unicode: false }), {
          frame: 1,
          seed: 0,
          height: 10,
        })
      ).toHaveLength(10);
  });
});
