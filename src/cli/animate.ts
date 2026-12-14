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
import { createScreen, cursorUp } from './screen.ts';
import type { Session } from './session.ts';

/** About 2.5 seconds at 10 frames a second. */
export const FPS = 10;
export const FRAMES = 25;

const ESC = '\u001b[';

/**
 * `now --animate`: plays the picture in place, under the report that is
 * already printed, then leaves the still picture so the terminal ends up
 * showing exactly the static report. Only the picture's 13 columns are
 * rewritten; the text beside it stays put for screen readers and copying.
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
  try {
    for (let frame = 1; frame < frames; frame++) {
      await session.sleep(1000 / FPS, session.signal);
      if (resized()) return;
      draw(drawFrame(picture.name, { frame, seed }, paint));
    }
    await session.sleep(1000 / FPS, session.signal);
  } finally {
    if (!resized()) draw(drawPicture(picture.name, paint));
    screen.restore();
  }
}

/** About four seconds of sky. */
export const SKY_FRAMES = 80;

/**
 * `now --animate` with the sky picture: it moves on from the still picture
 * already printed, changing only the cells that change, and stops on its
 * last frame. The text beside it is never written to.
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
  try {
    for (let frame = 1; frame < frames; frame++) {
      await session.sleep(1000 / SKY_FPS, session.signal);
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
    screen.restore();
  }
}
