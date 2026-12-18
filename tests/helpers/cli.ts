import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run, type Hooks, type Io } from '../../src/cli/run.ts';

export interface CliResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

export interface CliOptions {
  readonly env?: Record<string, string | undefined>;
  readonly hooks?: Hooks;
  /** Pretend stdout/stderr/stdin are terminals. */
  readonly tty?: boolean;
  readonly columns?: number;
  /** Terminal height; unset like a pipe, so nothing animates by default. */
  readonly rows?: number;
  readonly colorDepth?: number;
  /** Keys and raw mode for `live` (see fakeKeyboard). */
  readonly stdin?: Io['stdin'];
  /** Ctrl+C, as src/cli.ts wires it. */
  readonly signal?: AbortSignal;
  /** Reuse settings and cache between runs (see tempHome). */
  readonly home?: string;
  /** Stands in for the detached background refresh (see Io.refresh). */
  readonly refresh?: () => void;
}

/** A fresh, empty home for settings and cache. */
export function tempHome(): string {
  return mkdtempSync(join(tmpdir(), 'skycast-test-'));
}

/** Runs the CLI in memory, like a user in a terminal (or a pipe). */
export async function runCli(
  argv: readonly string[],
  options: CliOptions = {}
): Promise<CliResult> {
  let stdout = '';
  let stderr = '';
  const home = options.home ?? tempHome();
  const stream = (write: (text: string) => void) => ({
    write: (text: string) => {
      write(text);
      return true;
    },
    isTTY: options.tty ?? false,
    columns: options.columns ?? 80,
    ...(options.rows !== undefined && { rows: options.rows }),
    getColorDepth: () => options.colorDepth ?? 24,
  });
  const io: Io = {
    stdout: stream(text => (stdout += text)),
    stderr: stream(text => (stderr += text)),
    stdin: options.stdin ?? { isTTY: options.tty ?? false },
    env: {
      LANG: 'en_US.UTF-8',
      // A zone named after no place: nothing is guessed from the machine's
      // own zone, and units don't depend on it either.
      TZ: 'UTC',
      SKYCAST_CONFIG_DIR: join(home, 'config'),
      SKYCAST_CACHE_DIR: join(home, 'cache'),
      // Windows Terminal: the same Unicode output as on Linux and macOS.
      ...(process.platform === 'win32' && { WT_SESSION: 'skycast-test' }),
      ...options.env,
    },
    // The real platform: paths like C:\\… are only absolute on Windows.
    platform: process.platform,
    ...(options.refresh && { refresh: options.refresh }),
    ...(options.signal && { signal: options.signal }),
  };
  const code = await run(argv, io, {
    now: () => new Date('2026-09-26T21:30:00Z'),
    sleep: () => Promise.resolve(),
    ...options.hooks,
  });
  return { code, stdout, stderr };
}

/** A terminal keyboard: raw mode, and keys pressed from the test. */
export function fakeKeyboard() {
  const listeners = new Set<(chunk: string) => void>();
  const modes: boolean[] = [];
  return {
    stdin: {
      isTTY: true,
      setRawMode: (mode: boolean) => modes.push(mode),
      on: (_event: 'data', listener: (chunk: string) => void) =>
        listeners.add(listener),
      off: (_event: 'data', listener: (chunk: string) => void) =>
        listeners.delete(listener),
      resume: () => undefined,
      pause: () => undefined,
    },
    press(key: string) {
      for (const listener of listeners) listener(key);
    },
    /** Raw mode as it was set, in order. */
    modes,
    listening: () => listeners.size,
  };
}
