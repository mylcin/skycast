import { describe, expect, it } from 'vitest';
import { CancelledError } from '../../src/core/errors.ts';
import { mockApi } from '../helpers/api.ts';
import { fakeKeyboard, runCli, tempHome } from '../helpers/cli.ts';

const HIDE = '\u001b[?25l';
const SHOW = '\u001b[?25h';
const ALT = '\u001b[?1049h';
const MAIN = '\u001b[?1049l';
const FRAME = '\u001b[?2026h';
const terminal = { tty: true, rows: 40, colorDepth: 1 } as const;
const frames = (stdout: string): number => stdout.split(FRAME).length - 1;

describe('now --simulate', () => {
  it('shows the condition instead of the real one, by day or night', async () => {
    mockApi();
    const { stdout } = await runCli([
      'now',
      'Istanbul',
      '--simulate',
      'snow',
      '--night',
    ]);
    expect(stdout).toContain('Snow');
    expect(stdout).not.toContain('Overcast');
    expect(stdout).toContain('  *  *  *');
    const clear = await runCli(['now', 'Istanbul', '--simulate', 'CLEAR']);
    expect(clear.stdout).toContain(' Clear');
  });

  it('names the conditions it knows', async () => {
    const { code, stderr } = await runCli(['now', '--simulate', 'sunny']);
    expect(code).toBe(2);
    expect(stderr).toContain('“sunny” is not a condition to simulate');
    expect(stderr).toContain('thunderstorm');
  });
});

describe('now --animate', () => {
  it('plays the picture in place, then leaves the static report', async () => {
    mockApi();
    const { code, stdout } = await runCli(
      ['now', 'Istanbul', '--animate', '--simulate', 'rain'],
      terminal
    );
    expect(code).toBe(0);
    const [report = '', played = ''] = stdout.split(HIDE);
    // The first thing on screen is the whole static report.
    expect(report).toContain('Rain');
    expect(report).not.toContain('Overcast');
    expect(report).toContain('   / / / /');
    expect(frames(played)).toBe(25);
    expect(played.endsWith(SHOW)).toBe(true);
    // Up to the picture (under the two-line header and a blank line) and
    // back down past the view, every frame.
    const height = report.split('\n').length - 1;
    const up = `\u001b[${height - 3}A\r`;
    const down = `\u001b[${height - 3 - 4}B\r`;
    expect(played.split(up)).toHaveLength(26);
    expect(played.split(down)).toHaveLength(26);
    // The last frame is the still picture again.
    const last = played.split(FRAME).at(-1) ?? '';
    expect(last).toContain('   / / / /   \r\n  / / / /    ');
  });

  it('follows the setting and SKYCAST_ANIMATION, below the flags', async () => {
    mockApi();
    const home = tempHome();
    await runCli(['config', 'set', 'animation', 'on'], { home });
    const on = await runCli(['now', 'Istanbul'], { ...terminal, home });
    expect(on.stdout).toContain(HIDE);
    const short = await runCli(['Istanbul'], { ...terminal, home });
    expect(short.stdout).toContain(HIDE);
    for (const run of [
      runCli(['now', 'Istanbul', '--no-animate'], { ...terminal, home }),
      runCli(['now', 'Istanbul'], {
        ...terminal,
        home,
        env: { SKYCAST_ANIMATION: 'off' },
      }),
    ])
      expect((await run).stdout).not.toContain(HIDE);
    const env = await runCli(['now', 'Istanbul'], {
      ...terminal,
      env: { SKYCAST_ANIMATION: '1' },
    });
    expect(env.stdout).toContain(HIDE);
  });

  it('stays still where frames don’t belong', async () => {
    mockApi();
    const still = [
      runCli(['now', 'Istanbul', '--animate'], { rows: 40 }),
      runCli(['now', 'Istanbul', '--animate', '--json'], terminal),
      runCli(['now', 'Istanbul', '--animate', '--compact'], terminal),
      runCli(['now', 'Istanbul', '--animate', '--format', '1'], terminal),
      runCli(['now', 'Istanbul', '--animate', '--waybar'], terminal),
      runCli(['now', 'Istanbul', '--animate'], {
        ...terminal,
        env: { CI: '1' },
      }),
      runCli(['now', 'Istanbul', '--animate'], {
        ...terminal,
        env: { TERM: 'dumb' },
      }),
      // Taller than the terminal: moving up would draw over the wrong lines.
      runCli(['now', 'Istanbul', '--animate'], { ...terminal, rows: 12 }),
      // Too narrow for the picture.
      runCli(['now', 'Istanbul', '--animate'], { ...terminal, columns: 50 }),
    ];
    for (const result of await Promise.all(still)) {
      expect(result.code).toBe(0);
      expect(result.stdout).not.toContain(FRAME);
      expect(result.stdout).not.toContain(HIDE);
    }
  });

  it('stops on Ctrl+C with the cursor back and the still picture', async () => {
    mockApi();
    const controller = new AbortController();
    let waits = 0;
    const { code, stdout } = await runCli(['now', 'Istanbul', '--animate'], {
      ...terminal,
      signal: controller.signal,
      hooks: {
        sleep: (_ms, signal) => {
          if (++waits === 4) controller.abort();
          return signal?.aborted
            ? Promise.reject(new CancelledError())
            : Promise.resolve();
        },
      },
    });
    expect(code).toBe(130);
    expect(frames(stdout)).toBe(4);
    // Back below the view after the still picture, then the cursor.
    expect(stdout.endsWith(`B\r\u001b[?2026l${SHOW}`)).toBe(true);
  });
});

describe('live', () => {
  it('needs a terminal', async () => {
    const { code, stderr } = await runCli(['live', 'Istanbul']);
    expect(code).toBe(2);
    expect(stderr).toContain('skycast live needs a terminal');
  });

  it('draws full screen until q, then puts the terminal back', async () => {
    mockApi();
    const keyboard = fakeKeyboard();
    let waits = 0;
    const { code, stdout } = await runCli(
      ['live', 'Istanbul', '--simulate', 'thunderstorm'],
      {
        ...terminal,
        rows: 20,
        stdin: keyboard.stdin,
        hooks: {
          sleep: () => {
            if (++waits === 8) keyboard.press('q');
            return Promise.resolve();
          },
        },
      }
    );
    expect(code).toBe(0);
    expect(frames(stdout)).toBe(8);
    expect(stdout.startsWith(`${ALT}\u001b[H\u001b[J${HIDE}`)).toBe(true);
    expect(stdout.endsWith(`${SHOW}${MAIN}`)).toBe(true);
    expect(keyboard.modes).toEqual([true, false]);
    expect(keyboard.listening()).toBe(0);
    const first = stdout.split(FRAME)[1] ?? '';
    // 20 rows, none touching the last column.
    expect(first.split('\r\n')).toHaveLength(20);
    expect(first).toContain('Istanbul, TR');
    expect(first).toContain('Thunderstorm');
    expect(first).toContain('q quit');
  });

  it('quits on Esc and Ctrl+C, not on arrow keys', async () => {
    mockApi();
    for (const [key, quits] of [
      ['\u001b', true],
      ['\u0003', true],
      ['\u001b[A', false],
    ] as const) {
      const keyboard = fakeKeyboard();
      let waits = 0;
      const { code } = await runCli(['live', 'Istanbul'], {
        ...terminal,
        stdin: keyboard.stdin,
        hooks: {
          sleep: () => {
            waits++;
            if (waits === 2) keyboard.press(key);
            if (waits === 5) keyboard.press('Q');
            return Promise.resolve();
          },
        },
      });
      expect(code).toBe(0);
      expect(waits).toBe(quits ? 2 : 5);
    }
  });

  it('fetches again every ten minutes, through the cache', async () => {
    const log = mockApi();
    const keyboard = fakeKeyboard();
    let clock = Date.parse('2026-09-26T21:30:00Z');
    let waits = 0;
    await runCli(['live', 'Istanbul'], {
      ...terminal,
      stdin: keyboard.stdin,
      hooks: {
        now: () => new Date(clock),
        sleep: async () => {
          clock += 4 * 60_000;
          // Let a refresh in the background finish.
          await new Promise(resolve => setTimeout(resolve, 5));
          if (++waits === 9) keyboard.press('q');
        },
      },
    });
    // At the start, then 12 and 24 minutes in: frames every 4 minutes here,
    // and the forecast cache keeps answers for 10.
    expect(log.forecast.length).toBe(3);
  });

  it('exits as cancelled on a Ctrl+C signal', async () => {
    mockApi();
    const keyboard = fakeKeyboard();
    const controller = new AbortController();
    const { code, stdout } = await runCli(['live', 'Istanbul'], {
      ...terminal,
      stdin: keyboard.stdin,
      signal: controller.signal,
      hooks: {
        sleep: (_ms, signal) => {
          controller.abort();
          return signal?.aborted
            ? Promise.reject(new CancelledError())
            : Promise.resolve();
        },
      },
    });
    expect(code).toBe(130);
    expect(stdout.endsWith(`${SHOW}${MAIN}`)).toBe(true);
    expect(keyboard.modes).toEqual([true, false]);
  });
});
