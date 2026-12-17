import { describe, expect, it } from 'vitest';
import { contrast, type Rgb } from '../../src/renderers/ansi256.ts';
import { LIGHT_BACKGROUND } from '../../src/renderers/paint.ts';
import { mockApi } from '../helpers/api.ts';
import { runCli, tempHome } from '../helpers/cli.ts';

/** Every truecolor foreground in `text`. */
const colours = (text: string): Rgb[] =>
  [...text.matchAll(/\[38;2;(\d+);(\d+);(\d+)m/g)].map(([, r, g, b]): Rgb => [
    Number(r),
    Number(g),
    Number(b),
  ]);

/**
 * `now` in a truecolor terminal, with the ASCII picture: every colour in
 * it is skycast's own. The sky picture paints its own background.
 */
const now = (env: Record<string, string> = {}, home?: string) =>
  runCli(['now', 'Istanbul', '--ascii', '--no-animate'], {
    tty: true,
    colorDepth: 24,
    env,
    ...(home && { home }),
  });

describe('the light theme', () => {
  it('colours the report to read on a light background', async () => {
    mockApi();
    const dark = colours((await now()).stdout);
    const light = colours((await now({ SKYCAST_THEME: 'light' })).stdout);
    expect(light.length).toBeGreaterThan(5);
    expect(light).toHaveLength(dark.length);
    // Text 4.5:1 and the picture 3:1; the dark colours fall well short.
    for (const colour of light)
      expect(
        contrast(colour, LIGHT_BACKGROUND),
        String(colour)
      ).toBeGreaterThanOrEqual(3);
    expect(
      Math.min(...dark.map(colour => contrast(colour, LIGHT_BACKGROUND)))
    ).toBeLessThan(2);
  });

  it('comes from the setting or the terminal as well', async () => {
    mockApi();
    const light = (await now({ SKYCAST_THEME: 'light' })).stdout;
    expect((await now({ COLORFGBG: '0;15' })).stdout).toBe(light);
    const home = tempHome();
    await runCli(['config', 'set', 'theme', 'light'], { home });
    expect((await now({}, home)).stdout).toBe(light);
    // The variable wins over both.
    expect(
      (await now({ COLORFGBG: '0;15', SKYCAST_THEME: 'dark' }, home)).stdout
    ).toBe((await now()).stdout);
  });
});
