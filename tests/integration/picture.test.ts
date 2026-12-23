import { describe, expect, it } from 'vitest';
import { mockApi } from '../helpers/api.ts';
import { fakeKeyboard, runCli, tempHome } from '../helpers/cli.ts';

/** The first line of the overcast picture, and a half block of the sky. */
const CLOUD = '.--.';
const SKY = '\u2580';

describe('the picture', () => {
  it('stays out with --no-picture, and the readings take its room', async () => {
    mockApi();
    const shown = await runCli(['now', 'Istanbul']);
    expect(shown.stdout).toContain(CLOUD);
    const { code, stdout } = await runCli(['now', 'Istanbul', '--no-picture']);
    expect(code).toBe(0);
    expect(stdout).not.toContain(CLOUD);
    expect(stdout).toMatch(/^Overcast$/m);
    // Nothing else goes: the same readings, from the left edge.
    for (const word of ['Humidity', 'Sunrise', 'Sunset', 'Data:'])
      expect(stdout).toContain(word);
  });

  it('leaves out the sky and its animation too', async () => {
    mockApi();
    const terminal = {
      tty: true,
      rows: 40,
      colorDepth: 24,
      stdin: fakeKeyboard().stdin,
    };
    const run = (...flags: string[]) =>
      runCli(['now', 'Istanbul', '--animate', ...flags], terminal);
    expect((await run()).stdout).toContain(SKY);
    const { stdout } = await run('--no-picture');
    expect(stdout).not.toContain(SKY);
    // No frame was drawn: the cursor was never hidden.
    expect(stdout).not.toContain('\u001b[?25l');
  });

  it('stays out for good with the setting, in now and plain skycast', async () => {
    mockApi();
    const home = tempHome();
    await runCli(['config', 'set', 'city', 'Istanbul'], { home });
    expect((await runCli([], { home })).stdout).toContain(CLOUD);
    await runCli(['config', 'set', 'picture', 'off'], { home });
    expect((await runCli([], { home })).stdout).not.toContain(CLOUD);
    expect((await runCli(['now'], { home })).stdout).not.toContain(CLOUD);
    const env = { SKYCAST_PICTURE: 'on' };
    expect((await runCli(['now'], { home, env })).stdout).toContain(CLOUD);
  });

  it('stays out when the time zone names the place', async () => {
    mockApi();
    const env = { TZ: 'Europe/Istanbul', SKYCAST_PICTURE: 'off' };
    const { stdout } = await runCli([], { env });
    expect(stdout).toContain('Istanbul');
    expect(stdout).not.toContain(CLOUD);
  });
});

describe('help', () => {
  it('leaves out the options that are only for demos', async () => {
    for (const command of ['now', 'live']) {
      const { stdout } = await runCli([command, '--help']);
      expect(stdout).toContain('--country');
      expect(stdout).not.toContain('--simulate');
      expect(stdout).not.toContain('--night');
    }
    const { stdout } = await runCli(['completion', 'fish']);
    expect(stdout).toContain('no-picture');
    expect(stdout).not.toContain('simulate');
  });
});
