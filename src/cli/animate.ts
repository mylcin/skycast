import { drawFrame } from '../renderers/animation.ts';
import { drawPicture } from '../renderers/ascii-art.ts';
import type { CurrentView } from '../renderers/current.ts';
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
