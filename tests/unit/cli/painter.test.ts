import { describe, expect, it } from 'vitest';
import {
  paintRows,
  type ScreenCell,
  type ScreenRow,
} from '../../../src/cli/painter.ts';
import { SIMULATED_CONDITIONS, simulate } from '../../../src/core/simulate.ts';
import { cellStyle, skyFor, SKY_FPS } from '../../../src/renderers/sky.ts';
import { istanbulReport } from '../../helpers/reports.ts';
import { VirtualTerminal } from '../../helpers/terminal.ts';

const moveTo = (row: number, column: number): string =>
  `\u001b[${row + 1};${column + 1}H`;
const CLEAR = '\u001b[H\u001b[2J';
/** Frames of each sky in the long replay. */
const FRAMES = 8;

const cell = (ch: string, style = ''): ScreenCell => ({ style, ch });
const row = (chars: string, text?: string): ScreenRow => ({
  cells: Array.from(chars, ch => cell(ch)),
  ...(text !== undefined && { text }),
});

describe('paintRows', () => {
  it('writes nothing when nothing changed', () => {
    const rows = [row('abc', 'x'), row('def')];
    expect(paintRows(rows, rows, { full: false, moveTo })).toBe('');
  });

  it('writes a run of changed cells with one move', () => {
    const out = paintRows([row('abcdef')], [row('abXYef')], {
      full: false,
      moveTo,
    });
    // Nothing was coloured, so nothing needs resetting.
    expect(out).toBe(`${moveTo(0, 2)}XY`);
  });

  it('writes a short gap again rather than moving past it', () => {
    const near = paintRows([row('abcdef')], [row('XbcdeY')], {
      full: false,
      moveTo,
    });
    expect(near).toBe(`${moveTo(0, 0)}XbcdeY`);
    const far = paintRows([row('a'.repeat(20))], [row(`X${'a'.repeat(18)}Y`)], {
      full: false,
      moveTo,
    });
    expect(far).toBe(`${moveTo(0, 0)}X${moveTo(0, 19)}Y`);
  });

  it('writes colours only where they change', () => {
    const red = '\u001b[31m';
    const out = paintRows(
      undefined,
      [{ cells: [cell('a', red), cell('b', red), cell('c')] }],
      { full: true, moveTo, lines: false }
    );
    // The plain cell after the red ones is reset first.
    expect(out).toBe(`${moveTo(0, 0)}${red}ab\u001b[0mc`);
  });

  it('rewrites changed text after the cells and clears the line', () => {
    const out = paintRows([row('ab', 'old text')], [row('ab', 'new')], {
      full: false,
      moveTo,
    });
    expect(out).toBe(`${moveTo(0, 2)}\u001b[0mnew\u001b[0m\u001b[K`);
  });

  it('clears what is left when the screen has fewer rows', () => {
    const out = paintRows([row('a'), row('b'), row('c')], [row('a')], {
      full: false,
      moveTo,
    });
    expect(out).toBe(`${moveTo(1, 0)}\u001b[J`);
  });

  it('never writes past the cells beside other text', () => {
    const out = paintRows([row('abc')], [row('xbz')], {
      full: false,
      moveTo,
      lines: false,
    });
    expect(out).not.toContain('\u001b[K');
    expect(out).not.toContain('\u001b[J');
  });

  it('leaves the same screen as a full repaint, frame after frame', async () => {
    // A long run of real skies: scene changes, resizes and frames that
    // shrink, replayed through a terminal and checked against painting
    // each frame from scratch.
    const report = await istanbulReport();
    const sizes = [
      [80, 24],
      [100, 26],
      [40, 12],
      [64, 18],
      [30, 8],
    ] as const;
    let size = 0;
    let [cols, rows]: readonly [number, number] = sizes[0];
    let term = new VirtualTerminal(cols, rows);
    let shown: ScreenRow[] | undefined;
    let full = true;
    let checked = 0;
    for (let scene = 0; scene < SIMULATED_CONDITIONS.length * 2; scene++) {
      const name = SIMULATED_CONDITIONS[scene % SIMULATED_CONDITIONS.length];
      if (!name) continue;
      if (scene % 3 === 2) {
        size = (size + 1) % sizes.length;
        [cols, rows] = sizes[size] ?? sizes[0];
        term = new VirtualTerminal(cols, rows);
        full = true;
      }
      const height = rows - 2;
      const sky = skyFor(
        simulate(report, { simulate: name, night: scene % 2 === 1 }),
        cols - 1,
        height
      );
      if (!sky) throw new Error('no sky');
      for (let frame = 0; frame < FRAMES; frame++) {
        sky.advance(1 / SKY_FPS);
        const next: ScreenRow[] = [
          ...sky.draw().map(line => ({
            cells: line.map(c => cell(c.ch, cellStyle(c, 3))),
          })),
          { cells: [], text: `${name} ${frame}` },
          ...(frame % 4 === 0 ? [] : [{ cells: [], text: 'and a line' }]),
        ];
        term.write(
          `${full ? CLEAR : ''}${paintRows(shown, next, { full, moveTo })}`
        );
        shown = next;
        full = false;
        const fresh = new VirtualTerminal(cols, rows);
        fresh.write(
          `${CLEAR}${paintRows(undefined, next, { full: true, moveTo })}`
        );
        expect(term.dump()).toEqual(fresh.dump());
        expect(term.problems).toEqual([]);
        expect(term.lastColumnWrites).toBe(0);
        checked++;
      }
    }
    expect(checked).toBe(SIMULATED_CONDITIONS.length * 2 * FRAMES);
  }, 30_000);
});
