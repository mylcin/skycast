/**
 * Writes frames by changing only the cells that changed: a frame of a
 * full-screen sky is tens of kilobytes, and terminals that can't take it
 * in one go show half-drawn frames. Pure: it returns the text to write.
 */

const ESC = '\u001b[';
const RESET = `${ESC}0m`;
const CLEAR_LINE_END = `${ESC}K`;
const CLEAR_DOWN = `${ESC}J`;

/** One cell: the codes that colour it and its character. */
export interface ScreenCell {
  readonly style: string;
  readonly ch: string;
}

/** A row of the screen: cells from the left edge, then text after them. */
export interface ScreenRow {
  readonly cells: readonly ScreenCell[];
  /** Styled text after the cells; the rest of the line is cleared. */
  readonly text?: string;
}

export interface PaintOptions {
  /** Repaint every cell: the first frame, or after a resize. */
  readonly full: boolean;
  /** Escape codes that put the cursor at a row and column, from 0. */
  readonly moveTo: (row: number, column: number) => string;
  /**
   * Whether rows have text after their cells that owns the rest of the
   * line. Off for a picture drawn beside text it mustn't touch.
   */
  readonly lines?: boolean;
}

const same = (a: ScreenCell | undefined, b: ScreenCell): boolean =>
  a !== undefined && a.style === b.style && a.ch === b.ch;

/**
 * A cell written after cells in `style`: its codes, if they differ, and its
 * character. An unstyled cell after a styled one must not take its colours.
 */
const put = (cell: ScreenCell, style: string): string =>
  (cell.style === style ? '' : cell.style || RESET) + cell.ch;

/** The text that turns `previous` on screen into `rows`. */
export function paintRows(
  previous: readonly ScreenRow[] | undefined,
  rows: readonly ScreenRow[],
  { full, moveTo, lines = true }: PaintOptions
): string {
  let out = '';
  rows.forEach(({ cells, text = '' }, y) => {
    const old = full ? undefined : previous?.[y];
    // A row whose cells changed in number is written whole.
    const shaped = old !== undefined && old.cells.length === cells.length;
    const changed = (x: number): boolean =>
      !shaped || !same(old.cells[x], cells[x] ?? { style: '', ch: '' });
    let x = 0;
    while (x < cells.length) {
      if (!changed(x)) {
        x++;
        continue;
      }
      // A run of changed cells: one move, colours only where they change.
      out += moveTo(y, x);
      let style = '';
      while (x < cells.length) {
        const cell = cells[x];
        if (!cell) break;
        if (changed(x)) {
          out += put(cell, style);
          style = cell.style;
          x++;
          continue;
        }
        // Unchanged cells before the next change are written again when
        // that is shorter than moving past them: scattered rain is a few
        // cells apart.
        const skip = moveTo(y, x).length + (style ? RESET.length : 0);
        let end = x;
        while (end < cells.length && end - x <= skip && !changed(end)) end++;
        // Every cell takes at least a character: past `skip`, moving wins.
        if (end === cells.length || end - x > skip) break;
        let gap = '';
        let gapStyle = style;
        for (const same of cells.slice(x, end)) {
          gap += put(same, gapStyle);
          gapStyle = same.style;
        }
        if (gap.length > skip) break;
        out += gap;
        style = gapStyle;
        x = end;
      }
      if (style) out += RESET;
    }
    if (lines && (!shaped || (old.text ?? '') !== text))
      out += `${moveTo(y, cells.length)}${RESET}${text}${RESET}${CLEAR_LINE_END}`;
  });
  if (lines && !full && previous && previous.length > rows.length)
    out += `${moveTo(rows.length, 0)}${CLEAR_DOWN}`;
  return out;
}
