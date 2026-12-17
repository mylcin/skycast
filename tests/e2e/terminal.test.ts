import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  HANGING_LATITUDE,
  SLOW_LATITUDE,
  startFixtureServer,
  type FixtureServer,
} from '../../scripts/fixture-server.ts';
import { en } from '../../src/i18n/en.ts';

/**
 * The built CLI in a real pseudo-terminal, through script(1): raw mode,
 * signals from Ctrl+C and the cursor are the terminal's own here, not an
 * in-memory stand-in. macOS has the BSD script and Linux util-linux's;
 * Windows has neither, so it is skipped there.
 */
const CLI = fileURLToPath(new URL('../../dist/cli.mjs', import.meta.url));
const HIDE = '\u001b[?25l';
const SHOW = '\u001b[?25h';
const ALT = '\u001b[?1049h';
const MAIN = '\u001b[?1049l';
const FRAME = '\u001b[?2026h';

const hasScript =
  process.platform !== 'win32' &&
  spawnSync('sh', ['-c', 'command -v script']).status === 0;

let server: FixtureServer | undefined;

beforeAll(async () => {
  if (!hasScript) return;
  if (!existsSync(CLI))
    throw new Error('dist/cli.mjs is missing: run `npm run build` first.');
  server = await startFixtureServer();
});

afterAll(async () => {
  await server?.close();
});

function urls(): FixtureServer {
  if (!server) throw new Error('the fixture server is not running');
  return server;
}

interface Key {
  /** Pressed once the output so far passes this test. */
  readonly when: (output: string) => boolean;
  readonly key: string;
}

interface Session {
  /** Everything the terminal showed. */
  readonly output: string;
  /** The CLI's exit code. */
  readonly code: number;
  /** Whether the terminal was back in line mode (icanon) afterwards. */
  readonly lineMode: boolean;
}

const count = (text: string, part: string): number =>
  text.split(part).length - 1;

/**
 * Runs skycast in a 40 × 100 terminal and presses keys as it goes.
 *
 * BSD script needs a real pipe for stdin: Node gives a child a socket, and
 * on macOS a FIFO is one too. So keys go into a FIFO that cat copies into a
 * pipe, and the FIFO is closed once the terminal prints DONE, so cat (and
 * the shell waiting for it) can finish.
 */
async function inTerminal(args: string[], keys: Key[]): Promise<Session> {
  const home = mkdtempSync(join(tmpdir(), 'skycast-pty-'));
  const fifo = join(home, 'keys');
  spawnSync('mkfifo', [fifo]);
  // The exit code and terminal mode are printed after skycast exits, in the
  // same terminal. The shell ignores Ctrl+C, as the one a person types in
  // does: otherwise a second Ctrl+C landing just after skycast has exited
  // would end it before it prints them, and the run would hang.
  const command = [
    "trap '' INT",
    'stty rows 40 cols 100',
    `"${process.execPath}" "${CLI}" ${args.join(' ')}`,
    'echo "EXIT=$?"',
    'stty -a',
    'echo DONE',
  ].join('; ');
  const argv =
    process.platform === 'darwin'
      ? ['-q', '/dev/null', 'sh', '-c', command]
      : ['-qec', command, '/dev/null'];
  const child = spawn('sh', ['-c', 'cat "$0" | script "$@"', fifo, ...argv], {
    env: {
      PATH: process.env.PATH ?? '',
      SHELL: '/bin/sh',
      TERM: 'xterm-256color',
      LANG: 'en_US.UTF-8',
      TZ: 'Europe/Istanbul',
      SKYCAST_FORECAST_URL: urls().forecastUrl,
      SKYCAST_GEOCODING_URL: urls().geocodingUrl,
      SKYCAST_AIR_QUALITY_URL: urls().airQualityUrl,
      SKYCAST_CONFIG_DIR: join(home, 'config'),
      SKYCAST_CACHE_DIR: join(home, 'cache'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  // Opens once cat opens the other end.
  const input = await open(fifo, 'w');
  let output = '';
  let next = 0;
  let closing: Promise<void> | undefined;
  const timer = setTimeout(() => child.kill('SIGKILL'), 20_000);
  child.stdout.on('data', (chunk: Buffer) => {
    output += chunk.toString();
    const key = keys[next];
    if (key?.when(output)) {
      next++;
      void input.write(key.key);
    }
    if (output.includes('\nDONE')) closing ??= input.close();
  });
  await new Promise<void>((resolve, reject) => {
    child.on('error', reject);
    child.on('close', () => {
      resolve();
    });
  });
  clearTimeout(timer);
  await (closing ?? input.close());
  const [, after = ''] = output.split('EXIT=');
  return {
    output,
    code: Number(/^\d+/.exec(after)?.[0] ?? NaN),
    lineMode: /(^|\s)icanon/.test(after),
  };
}

/**
 * What the terminal showed after the spinner. An answer slower than 200 ms
 * (on a busy CI runner, or from SLOW_LATITUDE) brings up the spinner on
 * stderr: it hides the cursor and draws its frames with the same marker as
 * the animation, all before the report. None of that is the animation's.
 */
const afterSpinner = (output: string): string =>
  output.slice(output.lastIndexOf(en.cli.fetching) + 1);

/** Frames drawn after the spinner: the animation's, or live's. */
const frames = (output: string): number => count(afterSpinner(output), FRAME);

/** A place whose forecast comes late, after the spinner has drawn. */
const SLOW = ['--lat', SLOW_LATITUDE, '--lon', '0'];

/** Whether the cursor was shown again after it was last hidden. */
const cursorBack = (output: string): boolean =>
  output.lastIndexOf(SHOW) > output.lastIndexOf(HIDE);

describe.skipIf(!hasScript)('in a real terminal', () => {
  // In raw mode Ctrl+C is a key like any other: it ends the animation,
  // and the report is already printed, so the command succeeded. Keys wait
  // for the animation's own frames: pressed while the spinner turns, they
  // would come before raw mode, and Ctrl+C would cancel the request.
  it.each([
    { name: 'Ctrl+C', key: '\u0003' },
    { name: 'a letter', key: 'k' },
  ])(
    'plays now by default and stops on $name with the terminal back',
    async ({ key }) => {
      const { output, code, lineMode } = await inTerminal(
        ['now', 'Istanbul', '--simulate', 'rain'],
        [{ when: out => frames(out) >= 3, key }]
      );
      expect(afterSpinner(output)).toContain(HIDE);
      expect(cursorBack(output)).toBe(true);
      expect(frames(output)).toBeLessThan(35);
      expect(code).toBe(0);
      expect(lineMode).toBe(true);
    }
  );

  it('stops on Ctrl+C after a slow answer, once the spinner has gone', async () => {
    const { output, code, lineMode } = await inTerminal(
      ['now', ...SLOW, '--simulate', 'rain'],
      [{ when: out => frames(out) >= 3, key: '\u0003' }]
    );
    expect(output).toContain(en.cli.fetching);
    expect(afterSpinner(output)).toContain(HIDE);
    expect(cursorBack(output)).toBe(true);
    expect(frames(output)).toBeLessThan(35);
    expect(code).toBe(0);
    expect(lineMode).toBe(true);
  });

  const pictures = [
    // 256 colours: the sky, 1.8 seconds at 20 frames a second. The first
    // of the 36 is the still picture, printed with the report. A frame in
    // which no cell changes isn't written, and under a calm overcast night
    // one can come round (at some hours of the evening, as the scene
    // follows the clock), so up to 35 are.
    { flags: [], least: 31, most: 35, sky: true },
    { flags: ['--ascii'], least: 18, most: 18, sky: false },
  ];

  it.each(pictures)(
    'plays now --animate $flags to the end on its own',
    async ({ flags, least, most, sky }) => {
      const { output, code } = await inTerminal(
        ['now', 'Istanbul', '--animate', '--simulate', 'snow', ...flags],
        []
      );
      expect(frames(output)).toBeGreaterThanOrEqual(least);
      expect(frames(output)).toBeLessThanOrEqual(most);
      expect(output.includes('▀')).toBe(sky);
      expect(cursorBack(output)).toBe(true);
      expect(code).toBe(0);
    }
  );

  // What stopped the 0.5.0 release: on a busy runner the spinner came up,
  // and its frames were counted as the sky's.
  it.each(pictures)(
    'plays now --animate $flags to the end after a slow answer, past the spinner',
    async ({ flags, least, most, sky }) => {
      const { output, code } = await inTerminal(
        ['now', ...SLOW, '--animate', '--simulate', 'snow', ...flags],
        []
      );
      expect(output).toContain(en.cli.fetching);
      expect(count(output, FRAME)).toBeGreaterThan(frames(output));
      expect(frames(output)).toBeGreaterThanOrEqual(least);
      expect(frames(output)).toBeLessThanOrEqual(most);
      expect(output.includes('▀')).toBe(sky);
      expect(cursorBack(output)).toBe(true);
      expect(code).toBe(0);
    }
  );

  it('gives the cursor back when Ctrl+C comes twice during the spinner', async () => {
    const { output, code, lineMode } = await inTerminal(
      ['now', '--lat', HANGING_LATITUDE, '--lon', '0'],
      [
        { when: out => out.includes(HIDE), key: '\u0003' },
        { when: () => true, key: '\u0003' },
      ]
    );
    expect(output).toContain(HIDE);
    expect(cursorBack(output)).toBe(true);
    expect(code).toBe(130);
    expect(lineMode).toBe(true);
  });

  it('puts the screen, cursor and keyboard back when live quits', async () => {
    for (const key of ['q', '\u0003']) {
      const { output, code, lineMode } = await inTerminal(
        ['live', 'Istanbul', '--simulate', 'thunderstorm'],
        [{ when: out => frames(out) >= 3, key }]
      );
      expect(output.indexOf(ALT)).toBeGreaterThanOrEqual(0);
      expect(output.lastIndexOf(MAIN)).toBeGreaterThan(output.lastIndexOf(ALT));
      expect(cursorBack(output)).toBe(true);
      expect(code).toBe(0);
      expect(lineMode).toBe(true);
    }
  });
});
