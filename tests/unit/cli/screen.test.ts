import { afterEach, describe, expect, it } from 'vitest';
import {
  ALT_SCREEN,
  BEGIN_FRAME,
  createScreen,
  cursorUp,
  END_FRAME,
  HIDE_CURSOR,
  MAIN_SCREEN,
  onRestore,
  pendingRestores,
  restoreTerminal,
  SHOW_CURSOR,
} from '../../../src/cli/screen.ts';

function stream() {
  let text = '';
  return {
    write: (chunk: string) => {
      text += chunk;
      return true;
    },
    text: () => text,
  };
}

afterEach(() => {
  restoreTerminal();
});

describe('screen', () => {
  it('puts back what it changed, in reverse order', () => {
    const out = stream();
    const screen = createScreen(out);
    screen.hideCursor();
    screen.enterAlternate();
    expect(pendingRestores()).toBe(2);
    screen.restore();
    expect(out.text().endsWith(`${MAIN_SCREEN}${SHOW_CURSOR}`)).toBe(true);
    expect(out.text().startsWith(`${HIDE_CURSOR}${ALT_SCREEN}`)).toBe(true);
    expect(pendingRestores()).toBe(0);
    // Twice is harmless.
    screen.restore();
    expect(out.text().match(/\?25h/g)).toHaveLength(1);
  });

  it('is restored by restoreTerminal on a hard exit', () => {
    const out = stream();
    createScreen(out).hideCursor();
    restoreTerminal();
    expect(out.text()).toBe(`${HIDE_CURSOR}${SHOW_CURSOR}`);
    restoreTerminal();
    expect(out.text()).toBe(`${HIDE_CURSOR}${SHOW_CURSOR}`);
  });

  it('keeps restoring the others when one stream fails', () => {
    const good = stream();
    createScreen(good).hideCursor();
    createScreen({
      write: () => {
        throw new Error('EPIPE');
      },
    });
    onRestore(() => {
      throw new Error('closed');
    });
    expect(() => {
      restoreTerminal();
    }).not.toThrow();
    expect(good.text()).toContain(SHOW_CURSOR);
  });

  it('wraps frames in synchronised output and moves up for the next', () => {
    const out = stream();
    createScreen(out).frame('a\nb\n');
    expect(out.text()).toBe(`${BEGIN_FRAME}a\nb\n${END_FRAME}`);
    expect(cursorUp(2)).toBe('\u001b[2A\r');
    expect(cursorUp(0)).toBe('\r');
  });

  it('runs an undo step once, whichever comes first', () => {
    let runs = 0;
    const release = onRestore(() => {
      runs++;
    });
    release();
    release();
    restoreTerminal();
    expect(runs).toBe(1);
  });
});
