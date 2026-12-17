import { http as mock, HttpResponse } from 'msw';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { REFRESH_MS } from '../../src/cli/commands/live.ts';
import { CancelledError } from '../../src/core/errors.ts';
import { FORECAST_URL } from '../../src/providers/open-meteo/index.ts';
import { mockApi } from '../helpers/api.ts';
import { fakeKeyboard, runCli, tempHome } from '../helpers/cli.ts';
import { fixture } from '../helpers/fixtures.ts';
import { server } from '../helpers/msw.ts';
import { VirtualTerminal } from '../helpers/terminal.ts';

const HIDE = '\u001b[?25l';
const SHOW = '\u001b[?25h';
const ALT = '\u001b[?1049h';
const MAIN = '\u001b[?1049l';
const FRAME = '\u001b[?2026h';
const FRAME_END = '\u001b[?2026l';
const terminal = { tty: true, rows: 40, colorDepth: 1 } as const;
/** A terminal with a keyboard: the animation needs one, to be skipped. */
const animating = () => ({ ...terminal, stdin: fakeKeyboard().stdin });
const frames = (stdout: string): number => stdout.split(FRAME).length - 1;

/** The screen after the first `count` frames of `stdout`, replayed. */
function screenAfter(
  stdout: string,
  count: number,
  cols = 80,
  rows = 20
): VirtualTerminal {
  const term = new VirtualTerminal(cols, rows);
  let end = 0;
  for (let i = 0; i < count; i++)
    end = stdout.indexOf(FRAME_END, end) + FRAME_END.length;
  term.write(stdout.slice(0, end));
  return term;
}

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
      animating()
    );
    expect(code).toBe(0);
    const [report = '', played = ''] = stdout.split(HIDE);
    // The first thing on screen is the whole static report.
    expect(report).toContain('Rain');
    expect(report).not.toContain('Overcast');
    expect(report).toContain('   / / / /');
    expect(frames(played)).toBe(18);
    expect(played.endsWith(SHOW)).toBe(true);
    // Up to the picture (under the two-line header and a blank line) and
    // back down past the view, every frame.
    const height = report.split('\n').length - 1;
    const up = `\u001b[${height - 3}A\r`;
    const down = `\u001b[${height - 3 - 4}B\r`;
    expect(played.split(up)).toHaveLength(19);
    expect(played.split(down)).toHaveLength(19);
    // The last frame is the still picture again.
    const last = played.split(FRAME).at(-1) ?? '';
    expect(last).toContain('   / / / /   \r\n  / / / /    ');
  });

  it('plays by default, below the setting, SKYCAST_ANIMATION and the flags', async () => {
    mockApi();
    // Nothing set: now and the short form both play.
    for (const argv of [['now', 'Istanbul'], ['Istanbul']])
      expect((await runCli(argv, animating())).stdout).toContain(HIDE);
    for (const run of [
      runCli(['now', 'Istanbul', '--no-animate'], animating()),
      runCli(['now', 'Istanbul'], {
        ...animating(),
        env: { SKYCAST_ANIMATION: '0' },
      }),
    ])
      expect((await run).stdout).not.toContain(HIDE);
    // Turned off in the settings: still, even for weather that is new,
    // unless the variable or a flag says. A home each, so it is new.
    const off = async (argv: string[], env = {}): Promise<boolean> => {
      const home = tempHome();
      await runCli(['config', 'set', 'animation', 'off'], { home });
      const { stdout } = await runCli(argv, { ...animating(), home, env });
      return stdout.includes(HIDE);
    };
    expect(await off(['now', 'Istanbul'])).toBe(false);
    expect(await off(['now', 'Istanbul'], { SKYCAST_ANIMATION: '1' })).toBe(
      true
    );
    expect(await off(['now', 'Istanbul', '--animate'])).toBe(true);
  });

  it('plays when the weather is new: the first look today, or another kind', async () => {
    mockApi();
    const home = tempHome();
    const played = async (argv: string[], env = {}): Promise<boolean> =>
      (await runCli(argv, { ...animating(), home, env })).stdout.includes(HIDE);
    expect(await played(['now', 'Istanbul'])).toBe(true);
    // The same weather again, in either form, or seen without the picture
    // moving: nothing new.
    expect(await played(['Istanbul'])).toBe(false);
    expect(await played(['now', 'Istanbul'])).toBe(false);
    // Another place is new to you.
    expect(await played(['now', '--lat', '48.86', '--lon', '2.35'])).toBe(true);
    // Simulated weather is for trying the animations: it plays every time
    // and leaves what you really saw alone.
    for (let i = 0; i < 2; i++)
      expect(await played(['now', 'Istanbul', '--simulate', 'snow'])).toBe(
        true
      );
    expect(await played(['now', 'Istanbul'])).toBe(false);
    // The overcast sky starts to snow: new, with or without the cache.
    const forecast = fixture('forecast-istanbul') as {
      current: Record<string, unknown>;
    };
    server.use(
      mock.get(FORECAST_URL, () =>
        HttpResponse.json({
          ...forecast,
          current: { ...forecast.current, weather_code: 73 },
        })
      )
    );
    expect(await played(['now', 'Istanbul', '--no-cache'])).toBe(true);
    expect(await played(['now', 'Istanbul', '--no-cache'])).toBe(false);
    // --animate, SKYCAST_ANIMATION=always and the setting play every time.
    expect(await played(['now', 'Istanbul', '--animate'])).toBe(true);
    expect(
      await played(['now', 'Istanbul'], { SKYCAST_ANIMATION: 'always' })
    ).toBe(true);
    await runCli(['config', 'set', 'animation', 'always'], { home });
    expect(await played(['now', 'Istanbul'])).toBe(true);
    expect(await played(['now', 'Istanbul'])).toBe(true);
  });

  it('forgets what was seen when the cache is cleared', async () => {
    mockApi();
    const home = tempHome();
    const played = async (): Promise<boolean> =>
      (
        await runCli(['now', 'Istanbul'], { ...animating(), home })
      ).stdout.includes(HIDE);
    expect(await played()).toBe(true);
    expect(await played()).toBe(false);
    const cleared = await runCli(['cache', 'clear', '--json'], { home });
    // The place, its forecast and its air; what was seen goes too, but it
    // is no cached response.
    expect(JSON.parse(cleared.stdout)).toMatchObject({ cleared: 3 });
    expect(readdirSync(join(home, 'cache', 'seen'))).toEqual([]);
    expect(await played()).toBe(true);
  });

  it.each([1, 24] as const)(
    'ends on any key, Ctrl+C too, with the keyboard back (colour depth %i)',
    async colorDepth => {
      mockApi();
      for (const key of ['x', '\u0003', '\r']) {
        const keyboard = fakeKeyboard();
        let waits = 0;
        const { code, stdout } = await runCli(
          ['now', 'Istanbul', '--simulate', 'rain'],
          {
            ...terminal,
            colorDepth,
            stdin: keyboard.stdin,
            hooks: {
              sleep: (_ms, signal) => {
                if (++waits === 3) keyboard.press(key);
                return signal?.aborted
                  ? Promise.reject(new CancelledError())
                  : Promise.resolve();
              },
            },
          }
        );
        // The report was printed whole: skipping the rest is no error.
        expect(code).toBe(0);
        expect(frames(stdout)).toBe(colorDepth === 1 ? 3 : 2);
        expect(stdout.endsWith(SHOW)).toBe(true);
        // Raw mode for as long as it played, so keys were never echoed.
        expect(keyboard.modes).toEqual([true, false]);
        expect(keyboard.listening()).toBe(0);
      }
    }
  );

  it('stays still where frames don’t belong', async () => {
    mockApi();
    const still = [
      runCli(['now', 'Istanbul', '--animate'], { rows: 40 }),
      runCli(['now', 'Istanbul', '--animate', '--json'], animating()),
      runCli(['now', 'Istanbul', '--animate', '--compact'], animating()),
      runCli(['now', 'Istanbul', '--animate', '--format', '1'], animating()),
      runCli(['now', 'Istanbul', '--animate', '--waybar'], animating()),
      runCli(['now', 'Istanbul', '--animate'], {
        ...animating(),
        env: { CI: '1' },
      }),
      runCli(['now', 'Istanbul', '--animate'], {
        ...animating(),
        env: { TERM: 'dumb' },
      }),
      // No keyboard to skip it with, or one without raw mode.
      runCli(['now', 'Istanbul', '--animate'], {
        ...terminal,
        stdin: { isTTY: false },
      }),
      runCli(['now', 'Istanbul', '--animate'], terminal),
      // Taller than the terminal: moving up would draw over the wrong lines.
      runCli(['now', 'Istanbul', '--animate'], { ...animating(), rows: 12 }),
      // Too narrow for the picture.
      runCli(['now', 'Istanbul', '--animate'], {
        ...animating(),
        columns: 50,
      }),
    ];
    for (const result of await Promise.all(still)) {
      expect(result.code).toBe(0);
      expect(result.stdout).not.toContain(FRAME);
      expect(result.stdout).not.toContain(HIDE);
    }
  });

  it('stops on Ctrl+C as a signal with the cursor back and the still picture', async () => {
    mockApi();
    const controller = new AbortController();
    const keyboard = fakeKeyboard();
    let waits = 0;
    const { code, stdout } = await runCli(['now', 'Istanbul', '--animate'], {
      ...terminal,
      stdin: keyboard.stdin,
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
    expect(keyboard.modes).toEqual([true, false]);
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
    // The first frame fills the 20 rows, never touching the last column.
    const first = screenAfter(stdout, 1);
    const screen = first.text().join('\n');
    expect(screen).toContain('Istanbul, TR');
    expect(screen).toContain('Thunderstorm');
    expect(screen).toContain('q quit');
    expect(first.text().at(-1)?.trim()).not.toBe('');
    expect(first.lastColumnWrites).toBe(0);
    expect(first.problems).toEqual([]);
    // Later frames write only what moved: far less than the first.
    const [, one = '', two = ''] = stdout.split(FRAME);
    expect(two.length).toBeLessThan(one.length / 2);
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

  it.each([1, 24] as const)(
    'fetches again every ten minutes, through the cache (colour depth %i)',
    async colorDepth => {
      const log = mockApi();
      const keyboard = fakeKeyboard();
      const home = tempHome();
      let clock = Date.parse('2026-09-26T21:30:00Z');
      let due = clock + REFRESH_MS;
      let waits = 0;
      const cache = join(home, 'cache', 'http');
      /** Whether an answer fetched at this time has reached the cache. */
      const cachedAt = (at: number): boolean =>
        readdirSync(cache)
          .filter(name => name.endsWith('.json'))
          .some(
            name =>
              (
                JSON.parse(readFileSync(join(cache, name), 'utf8')) as {
                  storedAt?: unknown;
                }
              ).storedAt === at
          );
      await runCli(['live', 'Istanbul'], {
        ...terminal,
        colorDepth,
        home,
        stdin: keyboard.stdin,
        hooks: {
          now: () => new Date(clock),
          sleep: async () => {
            // A refresh started on this frame runs in the background: wait
            // until its answer is in the cache, however slow the machine,
            // and a moment more for it to settle, before time moves on.
            if (clock >= due) {
              due = clock + REFRESH_MS;
              const at = clock;
              await vi.waitFor(() => {
                expect(cachedAt(at)).toBe(true);
              });
            }
            await new Promise(resolve => setTimeout(resolve, 5));
            clock += 4 * 60_000;
            if (++waits === 9) keyboard.press('q');
          },
        },
      });
      // At the start, then 12 and 24 minutes in: frames every 4 minutes here,
      // and the forecast cache keeps answers for 10.
      expect(log.forecast.length).toBe(3);
    }
  );

  it.each([1, 24] as const)(
    'says when the terminal is too small (colour depth %i)',
    async colorDepth => {
      mockApi();
      const keyboard = fakeKeyboard();
      let waits = 0;
      const { code, stdout } = await runCli(['live', 'Istanbul'], {
        ...terminal,
        colorDepth,
        // One row short of the panel and a row of sky.
        rows: 5,
        stdin: keyboard.stdin,
        hooks: {
          sleep: () => {
            if (++waits === 2) keyboard.press('q');
            return Promise.resolve();
          },
        },
      });
      expect(code).toBe(0);
      const screen = screenAfter(stdout, 2, 80, 5);
      expect(screen.text()[0]?.trimEnd()).toBe('Make the window bigger.');
      expect(screen.text().slice(1).join('').trim()).toBe('');
      expect(screen.problems).toEqual([]);
    }
  );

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

describe('the sky picture', () => {
  const colour = { tty: true, rows: 40, colorDepth: 24 } as const;
  const SKY_COLUMNS = 30;

  it('shows the sky beside the readings on a colour terminal', async () => {
    mockApi();
    const { code, stdout } = await runCli(['now', 'Istanbul'], colour);
    expect(code).toBe(0);
    expect(stdout).toContain('▀');
    expect(stdout).toContain('\u001b[48;2;');
    const term = new VirtualTerminal(80, 40);
    term.write(stdout);
    expect(term.problems).toEqual([]);
    const text = term.text();
    // Under the header and a blank line: 8 rows of sky, readings 3 columns on.
    const row = text.findIndex(line => line.includes('Overcast'));
    expect(row).toBe(3);
    expect(text[row]?.indexOf('Overcast')).toBe(SKY_COLUMNS + 3);
  });

  it('keeps the ASCII picture without the colours, Unicode or room', async () => {
    mockApi();
    const ascii = [
      runCli(['now', 'Istanbul'], { ...colour, colorDepth: 4 }),
      runCli(['now', 'Istanbul', '--ascii'], colour),
      runCli(['now', 'Istanbul', '--no-color'], colour),
      runCli(['now', 'Istanbul'], { ...colour, columns: 64 }),
      runCli(['now', 'Istanbul']),
    ];
    for (const result of await Promise.all(ascii)) {
      expect(result.code).toBe(0);
      expect(result.stdout).not.toContain('▀');
      expect(result.stdout).toContain('Overcast');
    }
    // 256 colours are enough.
    const eight = await runCli(['now', 'Istanbul'], {
      ...colour,
      colorDepth: 8,
    });
    expect(eight.stdout).toContain('▀');
    expect(eight.stdout).toContain('\u001b[48;5;');
    expect(eight.stdout).not.toContain('\u001b[48;2;');
  });

  it('moves on from the still picture in place, touching nothing beside it', async () => {
    mockApi();
    const { code, stdout } = await runCli(
      ['now', 'Istanbul', '--simulate', 'rain'],
      { ...colour, stdin: fakeKeyboard().stdin }
    );
    expect(code).toBe(0);
    const [report = '', played = ''] = stdout.split(HIDE);
    const height = report.split('\n').length - 1;
    // 36 frames, the first of them the still picture; rain moves in nearly
    // every one.
    expect(frames(played)).toBeGreaterThan(30);
    expect(played.endsWith(SHOW)).toBe(true);

    const term = new VirtualTerminal(80, 40);
    term.write(report);
    const still = term.text();
    const beside = (lines: string[]): string[] =>
      lines.map(line => line.slice(SKY_COLUMNS));
    term.write(played);
    expect(term.problems).toEqual([]);
    expect(term.cursorVisible).toBe(true);
    // The readings and everything else are exactly as printed; the sky moved.
    expect(beside(term.text())).toEqual(beside(still));
    expect(term.text().slice(3, 11)).not.toEqual(still.slice(3, 11));
    // And the cursor is back under the view.
    expect(term.cursor()).toEqual({ row: height, col: 0 });
  });

  it('draws live in colour, writing only what moved', async () => {
    mockApi();
    const keyboard = fakeKeyboard();
    let waits = 0;
    const { code, stdout } = await runCli(
      ['live', 'Istanbul', '--simulate', 'snow'],
      {
        ...colour,
        rows: 20,
        stdin: keyboard.stdin,
        hooks: {
          sleep: () => {
            if (++waits === 6) keyboard.press('q');
            return Promise.resolve();
          },
        },
      }
    );
    expect(code).toBe(0);
    expect(frames(stdout)).toBe(6);
    const first = screenAfter(stdout, 1);
    const screen = first.text();
    expect(screen.join('\n')).toContain('Snow');
    expect(screen.join('\n')).toContain('q quit');
    expect(screen[0]).toContain('▀');
    expect(first.lastColumnWrites).toBe(0);
    expect(first.problems).toEqual([]);
    const [, one = '', two = ''] = stdout.split(FRAME);
    expect(two.length).toBeLessThan(one.length / 2);
    // Every later frame leaves what a full repaint would.
    const all = screenAfter(stdout, 6);
    expect(all.problems).toEqual([]);
  });
});
