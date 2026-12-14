import type { Location } from '../core/models.ts';

/** The parts of a writable stream the CLI uses. */
export interface OutputStream {
  write(chunk: string): unknown;
  readonly isTTY?: boolean;
  readonly columns?: number;
  readonly rows?: number;
  getColorDepth?(env?: Readonly<Record<string, string | undefined>>): number;
  /** Terminal size changes, for `skycast live`. */
  on?(event: 'resize', listener: () => void): unknown;
  off?(event: 'resize', listener: () => void): unknown;
}

/** The parts of stdin the CLI uses: keys for `skycast live`. */
export interface InputStream {
  readonly isTTY?: boolean;
  setRawMode?(mode: boolean): unknown;
  on?(event: 'data', listener: (chunk: Buffer | string) => void): unknown;
  off?(event: 'data', listener: (chunk: Buffer | string) => void): unknown;
  resume?(): unknown;
  pause?(): unknown;
  /** Lines of JSON-RPC for `skycast mcp`. */
  [Symbol.asyncIterator]?(): AsyncIterator<Buffer | string>;
  destroy?(): unknown;
}

/** Everything the CLI takes from the process, so tests can run it in memory. */
export interface Io {
  readonly stdout: OutputStream;
  readonly stderr: OutputStream;
  readonly stdin: InputStream;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly platform: NodeJS.Platform;
  /** Aborted on Ctrl+C. */
  readonly signal?: AbortSignal;
  /**
   * Runs this same command again, detached and silent, with REFRESH_ENV
   * set: it fetches what a cache-first answer left expired and exits.
   * Unset where that can't work (tests running the CLI in memory).
   */
  readonly refresh?: () => void;
}

/** Set in a background refresh, so it fetches instead of answering from cache. */
export const REFRESH_ENV = 'SKYCAST_REFRESHING';

/** Test seams. Production leaves them unset. */
export interface Hooks {
  readonly fetch?: typeof fetch;
  readonly now?: () => Date;
  /** Replaces the interactive picker; also makes the session interactive. */
  readonly choose?: (
    places: readonly Location[],
    query: string
  ) => Promise<Location>;
  readonly homedir?: string;
  /** Replaces the retry back-off wait. */
  readonly sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}
