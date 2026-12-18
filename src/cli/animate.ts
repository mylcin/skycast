import { drawFrame } from '../renderers/animation.ts';
import { drawPicture } from '../renderers/ascii-art.ts';
import type { CurrentView } from '../renderers/current.ts';
import {
  cellStyle,
  SKY_FPS,
  type Sky,
  type SkyCell,
} from '../renderers/sky.ts';
import { paintRows, type ScreenRow } from './painter.ts';
import { createScreen, cursorUp, onRestore } from './screen.ts';
import type { Session } from './session.ts';

interface Keys {
  /** Aborted by a key, or by Ctrl+C as a signal. */
  readonly signal: AbortSignal;
  readonly skipped: () => boolean;
  /** Stops listening and puts the keyboard back. */
  readonly stop: () => void;
}

/**
 * Any key ends the animation where it is: the report is already on screen,
 * so the command has done its work, and Ctrl+C (a key in raw mode) is no
 * error either. Raw mode also keeps what is typed off the screen, where it
 * would move the cursor the frames are drawn from.
 */
function skipOnKey(session: Session): Keys {
  const { stdin } = session;
  const skip = new AbortController();
  const onKey = (): void => {
    skip.abort();
  };
  stdin.setRawMode?.(true);
  const cooked = onRestore(() => {
    stdin.setRawMode?.(false);
    stdin.pause?.();
  });
  stdin.on?.('data', onKey);
  stdin.resume?.();
  return {
    signal: session.signal
      ? AbortSignal.any([session.signal, skip.signal])
      : skip.signal,
    skipped: () => skip.signal.aborted,
    stop: () => {
      stdin.off?.('data', onKey);
      cooked();
    },
  };
}

/** Waits for the next frame; false once a key has ended the animation. */
async function nextFrame(
  session: Session,
  ms: number,
  keys: Keys
): Promise<boolean> {
  try {
    await session.sleep(ms, keys.signal);
  } catch (error) {
    if (!keys.skipped()) throw error;
  }
  return !keys.skipped();
}

/**
 * About 1.8 seconds at 10 frames a second: long enough to see the weather
 * move, short enough not to keep the prompt waiting.
 */
export const FPS = 10;
export const FRAMES = 18;

const ESC = '\u001b[';

/**
 * `now --animate`: plays the picture in place, under the report that is
 * already printed, then leaves the still picture so the terminal ends up
 * showing exactly the static report. Only the picture's 13 columns are
 * rewritten; the text beside it stays put for screen readers and copying.
 * Any key stops it early.
 *
 * Nothing happens unless the whole view is on screen: moving the cursor up
 * past the top of the terminal would draw over the wrong lines. A resize
 * stops it, since the terminal may have rewrapped the lines.
 */
export async function playPicture(
  session: Session,
  view: CurrentView,
  frames = FRAMES
): Promise<void> {
  const { picture } = view;
  const { stdout } = session;
  if (!picture || stdout.rows === undefined || view.height >= stdout.rows)
    return;
  const columns = stdout.columns;
  const resized = (): boolean => stdout.columns !== columns;
  const { paint } = session.render;
  const seed = session.now().getTime() % 997;
  const screen = createScreen(stdout);
  const up = view.height - picture.row;
  const draw = (lines: readonly string[]): void => {
    const down = up - (lines.length - 1);
    screen.frame(`${cursorUp(up)}${lines.join('\r\n')}${ESC}${down}B\r`);
  };

  screen.hideCursor();
  const keys = skipOnKey(session);
  try {
    for (let frame = 1; frame < frames; frame++) {
      if (!(await nextFrame(session, 1000 / FPS, keys)) || resized()) return;
      draw(drawFrame(picture.name, { frame, seed }, paint));
    }
    await nextFrame(session, 1000 / FPS, keys);
  } finally {
    keys.stop();
    if (!resized()) draw(drawPicture(picture.name, paint));
    screen.restore();
  }
}

/** About 1.8 seconds of sky, as long as the ASCII picture plays. */
export const SKY_FRAMES = 36;

/**
 * `now --animate` with the sky picture: it moves on from the still picture
 * already printed, changing only the cells that change, and stops on its
 * last frame, or on the frame it has reached when a key is pressed. The
 * text beside it is never written to.
 */
export async function playSky(
  session: Session,
  view: CurrentView,
  sky: Sky,
  frames = SKY_FRAMES
): Promise<void> {
  const { picture } = view;
  const { stdout } = session;
  if (!picture || stdout.rows === undefined || view.height >= stdout.rows)
    return;
  const columns = stdout.columns;
  const level = session.render.paint.level;
  const toRows = (cells: readonly (readonly SkyCell[])[]): ScreenRow[] =>
    cells.map(row => ({
      cells: row.map(cell => ({ style: cellStyle(cell, level), ch: cell.ch })),
    }));
  // The cursor waits on the line under the view; the picture's first row
  // is `up` lines above it. Moves are relative: the view may have scrolled.
  const up = view.height - picture.row;
  let line = 0;
  const moveTo = (row: number, column: number): string => {
    const target = row - up;
    const by = target - line;
    line = target;
    return `${by < 0 ? `${ESC}${-by}A` : by > 0 ? `${ESC}${by}B` : ''}${ESC}${column + 1}G`;
  };
  const home = (): string => {
    const by = -line;
    line = 0;
    return `${by > 0 ? `${ESC}${by}B` : ''}\r`;
  };

  let shown = toRows(sky.draw());
  const screen = createScreen(stdout);
  screen.hideCursor();
  const keys = skipOnKey(session);
  try {
    for (let frame = 1; frame < frames; frame++) {
      if (!(await nextFrame(session, 1000 / SKY_FPS, keys))) return;
      if (stdout.columns !== columns) return;
      sky.advance(1 / SKY_FPS);
      const next = toRows(sky.draw());
      const text = paintRows(shown, next, {
        full: false,
        moveTo,
        lines: false,
      });
      shown = next;
      if (text) screen.frame(`${text}${home()}`);
    }
  } finally {
    keys.stop();
    screen.restore();
  }
}
