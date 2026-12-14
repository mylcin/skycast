import type { OutputStream } from './io.ts';

/**
 * Terminal state that must be undone: a hidden cursor, the alternate
 * screen. Everything that changes it goes through here, so one call puts
 * the terminal back however skycast stops: normal exit, Ctrl+C (twice),
 * SIGTERM or a closed pipe. See restoreTerminal and src/cli.ts.
 */

const ESC = '\u001b[';
export const HIDE_CURSOR = `${ESC}?25l`;
export const SHOW_CURSOR = `${ESC}?25h`;
export const ALT_SCREEN = `${ESC}?1049h`;
export const MAIN_SCREEN = `${ESC}?1049l`;
/** Synchronised output (DECSET 2026): the terminal paints a frame at once. */
export const BEGIN_FRAME = `${ESC}?2026h`;
export const END_FRAME = `${ESC}?2026l`;
export const HOME = `${ESC}H`;
export const CLEAR_DOWN = `${ESC}J`;
export const CLEAR_SCREEN = `${ESC}2J`;
export const CLEAR_LINE_END = `${ESC}K`;
export const cursorUp = (lines: number): string =>
  lines > 0 ? `${ESC}${lines}A\r` : '\r';

/** What undoes each change, newest last. */
const pending = new Map<symbol, () => void>();

/** Undoes every change still in effect, newest first. Safe to call twice. */
export function restoreTerminal(): void {
  const undo = [...pending.values()].reverse();
  pending.clear();
  for (const step of undo) {
    try {
      step();
    } catch {
      // A closed stream can't be restored, and must not stop the others.
    }
  }
}

/** Registers an undo step; the returned function runs it once. */
export function onRestore(undo: () => void): () => void {
  const key = Symbol('restore');
  pending.set(key, undo);
  return () => {
    if (!pending.delete(key)) return;
    undo();
  };
}

/** Changes still waiting to be undone, for tests. */
export const pendingRestores = (): number => pending.size;

export interface Screen {
  hideCursor(): void;
  /** Switches to the alternate screen and clears it. */
  enterAlternate(): void;
  /** Writes a frame in one paint, where the terminal supports it. */
  frame(text: string): void;
  write(text: string): void;
  /** Puts back what this screen changed. */
  restore(): void;
}

/** A screen on one stream, usually stdout or stderr. */
export function createScreen(stream: OutputStream): Screen {
  const undo: (() => void)[] = [];
  const write = (text: string): void => {
    stream.write(text);
  };
  const change = (apply: string, revert: string): void => {
    write(apply);
    undo.push(
      onRestore(() => {
        write(revert);
      })
    );
  };
  return {
    hideCursor: () => {
      change(HIDE_CURSOR, SHOW_CURSOR);
    },
    enterAlternate: () => {
      change(ALT_SCREEN, MAIN_SCREEN);
      write(`${HOME}${CLEAR_DOWN}`);
    },
    frame: text => {
      write(`${BEGIN_FRAME}${text}${END_FRAME}`);
    },
    write,
    restore: () => {
      for (const step of undo.splice(0).reverse()) step();
    },
  };
}
