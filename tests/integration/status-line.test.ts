import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { mockApi } from '../helpers/api.ts';
import { runCli, tempHome, type CliOptions } from '../helpers/cli.ts';

const START = Date.parse('2026-09-26T21:30:00Z');
const minutesLater = (minutes: number): NonNullable<CliOptions['hooks']> => ({
  now: () => new Date(START + minutes * 60_000),
});

describe('now --format', () => {
  it('prints one line for a status bar', async () => {
    mockApi();
    const { code, stdout, stderr } = await runCli([
      'now',
      'Istanbul',
      '--format',
      '3',
    ]);
    expect(code).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toBe('Istanbul: ☁️ 19°C\n');
  });

  it('uses the default place and the UI language', async () => {
    mockApi();
    const home = tempHome();
    await runCli(['config', 'set', 'city', 'Istanbul'], { home });
    const { stdout } = await runCli(
      ['now', '--lang', 'tr', '--format', '%C, %h, %w'],
      { home }
    );
    expect(stdout).toBe('Kapalı, %78, ↙18 km/sa\n');
  });

  it('rejects an unknown code before asking the API', async () => {
    const log = mockApi();
    const { code, stdout, stderr } = await runCli([
      'now',
      'Istanbul',
      '--format',
      '%t %q',
    ]);
    expect(code).toBe(2);
    expect(stdout).toBe('');
    expect(stderr).toContain('“%q” is not a format code.');
    expect(stderr).toContain('%c %C %x');
    expect(log.geocoding).toHaveLength(0);
    expect(log.forecast).toHaveLength(0);
  });

  it('cannot be combined with --json', async () => {
    const log = mockApi();
    const { code, stderr } = await runCli([
      'now',
      'Istanbul',
      '--format',
      '1',
      '--json',
    ]);
    expect(code).toBe(2);
    expect(stderr).toContain('--format and --json can’t be used together.');
    expect(log.forecast).toHaveLength(0);
  });
});

describe('now --waybar', () => {
  const parse = (stdout: string) =>
    JSON.parse(stdout) as {
      text: string;
      tooltip: string;
      class: string[];
      alt: string;
    };

  it('prints one line of JSON for a Waybar custom module', async () => {
    mockApi();
    const { code, stdout, stderr } = await runCli(
      ['now', 'Istanbul', '--waybar'],
      // Bars aren't terminals: no colour codes even when forced.
      { env: { FORCE_COLOR: '3' } }
    );
    expect(code).toBe(0);
    expect(stderr).toBe('');
    expect(stdout.endsWith('}\n')).toBe(true);
    expect(stdout.trimEnd().split('\n')).toHaveLength(1);
    const module = parse(stdout);
    expect(module.text).toBe('☁️ 19°C');
    expect(module.class).toEqual(['cloudy', 'night']);
    expect(module.alt).toBe('cloudy-night');
    expect(module.tooltip).toContain('Istanbul');
    expect(module.tooltip).toContain('Overcast');
    expect(module.tooltip).not.toContain('Open-Meteo');
    expect(stdout).not.toContain('\\u001b');
  });

  it('takes the bar text from --format', async () => {
    mockApi();
    const { stdout } = await runCli([
      'now',
      'Istanbul',
      '--waybar',
      '--format',
      '%l %t',
    ]);
    expect(parse(stdout).text).toBe('Istanbul 19°C');
  });

  it('cannot be combined with --json', async () => {
    const log = mockApi();
    const { code, stderr } = await runCli([
      'now',
      'Istanbul',
      '--waybar',
      '--json',
    ]);
    expect(code).toBe(2);
    expect(stderr).toContain('--waybar and --json can’t be used together.');
    expect(log.forecast).toHaveLength(0);
  });
});

describe('cache first for status bars', () => {
  function bar() {
    const log = mockApi();
    const home = tempHome();
    const refresh = vi.fn();
    const run = (minutes: number, extra: string[] = [], options = {}) =>
      runCli(['now', 'Istanbul', ...extra], {
        home,
        refresh,
        hooks: minutesLater(minutes),
        ...options,
      });
    return { log, home, refresh, run };
  }

  it('answers from an expired entry at once and refreshes it later', async () => {
    const { log, home, refresh, run } = bar();
    expect((await run(0, ['--format', '1'])).stdout).toBe('☁️ 19°C\n');
    expect(log.forecast).toHaveLength(1);
    expect(refresh).not.toHaveBeenCalled();

    // Past the 10-minute TTL: the same answer, no request, one refresh.
    const later = await run(11, ['--format', '1']);
    expect(later.stdout).toBe('☁️ 19°C\n');
    expect(later.stderr).toBe('');
    expect(log.forecast).toHaveLength(1);
    expect(refresh).toHaveBeenCalledOnce();
    expect(readdirSync(join(home, 'cache', 'http'))).toContainEqual(
      expect.stringMatching(/\.refresh$/)
    );

    // A bar that polls again soon doesn't start another one.
    await run(12, ['--format', '1']);
    expect(refresh).toHaveBeenCalledOnce();
    expect(log.forecast).toHaveLength(1);
  });

  it('fetches in the refresh itself', async () => {
    const { log, refresh, run } = bar();
    await run(0, ['--format', '1']);
    await run(11, ['--format', '1'], {
      env: { SKYCAST_REFRESHING: '1' },
    });
    expect(log.forecast).toHaveLength(2);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('answers --waybar from the cache too', async () => {
    const { log, refresh, run } = bar();
    await run(0, ['--waybar']);
    const later = await run(11, ['--waybar']);
    expect(JSON.parse(later.stdout)).toMatchObject({ text: '☁️ 19°C' });
    expect(log.forecast).toHaveLength(1);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('is only for --format, and not with --no-cache', async () => {
    const { log, refresh, run } = bar();
    await run(0, ['--format', '1']);
    await run(11);
    expect(log.forecast).toHaveLength(2);
    await run(11, ['--format', '1', '--no-cache']);
    expect(log.forecast).toHaveLength(3);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('waits for fresh data once the entry is a day old', async () => {
    const { log, refresh, run } = bar();
    await run(0, ['--format', '1']);
    await run(25 * 60, ['--format', '1']);
    expect(log.forecast).toHaveLength(2);
    expect(refresh).not.toHaveBeenCalled();
  });
});
