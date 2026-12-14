import { CancelledError, UsageError } from '../../core/errors.ts';
import type { Location, WeatherReport } from '../../core/models.ts';
import { simulate, type Simulation } from '../../core/simulate.ts';
import type { ForecastRequest } from '../../providers/types.ts';
import { hasSkyColours } from '../../renderers/current.ts';
import { liveCells, liveFits, livePanel } from '../../renderers/live.ts';
import type { Sky } from '../../renderers/sky.ts';
import { truncate } from '../../renderers/text.ts';
import { locate, type PlaceInput } from '../locate.ts';
import { paintRows, type ScreenRow } from '../painter.ts';
import { CLEAR_SCREEN, createScreen, HOME, onRestore } from '../screen.ts';
import type { Session } from '../session.ts';
import { fetchReports } from './weather.ts';

/** Frames a second for the ASCII sky; the colour sky has its own. */
const FPS = 10;
const ESC = '\u001b[';
const moveTo = (row: number, column: number): string =>
  `${ESC}${row + 1};${column + 1}H`;
/** How often the readings are fetched again (through the cache). */
export const REFRESH_MS = 10 * 60_000;
/** q, Esc on its own (not an arrow key's escape sequence) and Ctrl+C. */
const QUIT_KEYS = new Set(['q', 'Q', '\u001b', '\u0003']);
const REQUEST: ForecastRequest = { current: true, days: 1, hours: 12 };

type Fallback = () => Location | undefined;

/**
 * `skycast live`: the weather full screen until q, Esc or Ctrl+C. Draws on
 * the alternate screen, so the shell comes back as it was; resizes relayout
 * on the next frame. Everything it changes is registered with screen.ts,
 * so even a hard exit leaves a working terminal.
 */
export async function live(
  session: Session,
  input: PlaceInput & Simulation,
  fallback?: Fallback
): Promise<void> {
  const { stdout, stdin, t } = session;
  if (
    session.json ||
    !stdout.isTTY ||
    !stdin.isTTY ||
    !stdin.setRawMode ||
    !stdin.on ||
    !stdin.off
  )
    throw new UsageError(t.cli.liveNeedsTerminal);

  // Prompts, the spinner and errors work as usual until the first frame.
  const location = await locate(session, input, fallback);
  const [first] = await fetchReports(session, [location], REQUEST);
  if (!first) return;
  let report: WeatherReport = simulate(first, input);

  const quit = new AbortController();
  const signal = session.signal
    ? AbortSignal.any([session.signal, quit.signal])
    : quit.signal;
  const onKey = (chunk: Buffer | string): void => {
    if (QUIT_KEYS.has(chunk.toString())) quit.abort();
  };
  let clear = true;
  const onResize = (): void => {
    clear = true;
  };
  // Later fetches stay quiet: no spinner or notice over the picture; the
  // panel says when the data is old.
  const refresh = async (): Promise<void> => {
    const [next] = await session.services.weather.reports([location], REQUEST, {
      units: session.units,
      signal,
    });
    if (next) report = simulate(next, input);
  };

  // The colour sky where the terminal has the colours, as its own chunk.
  const painter = hasSkyColours(session.render)
    ? await import('../../renderers/sky.ts')
    : undefined;
  const fps = painter?.SKY_FPS ?? FPS;
  const level = session.render.paint.level;
  let sky: Sky | null = null;
  let skyReport = report;

  /** One screen as rows: the sky's cells, then the panel's lines. */
  const draw = (width: number, height: number, frame: number): ScreenRow[] => {
    const ctx = { ...session.render, width };
    const text = (line: string): ScreenRow => ({ cells: [], text: line });
    if (!painter) {
      const ascii = liveCells(report, ctx, { frame, seed, height });
      return [
        ...ascii.sky.map(row => ({
          cells: row.map(ch => ({ style: '', ch })),
        })),
        ...ascii.panel.map(text),
      ];
    }
    if (!liveFits(width, height))
      return [text(truncate(t.live.tooSmall, width, ctx.symbols.ellipsis))];
    const panel = livePanel(report, ctx);
    const skyHeight = height - panel.length;
    if (sky && skyReport !== report) {
      const scene = painter.skyScene(report);
      if (scene) sky.setScene(scene);
    }
    skyReport = report;
    if (sky) {
      sky.resize(width, skyHeight);
      sky.advance(1 / fps);
    } else sky = painter.skyFor(report, width, skyHeight);
    const cells = sky?.draw() ?? [];
    return [
      ...cells.map(row => ({
        cells: row.map(cell => ({
          style: painter.cellStyle(cell, level),
          ch: cell.ch,
        })),
      })),
      ...panel.map(text),
    ];
  };

  const screen = createScreen(stdout);
  screen.enterAlternate();
  screen.hideCursor();
  stdin.setRawMode(true);
  const cooked = onRestore(() => {
    stdin.setRawMode?.(false);
    stdin.pause?.();
  });
  stdin.on('data', onKey);
  stdin.resume?.();
  stdout.on?.('resize', onResize);

  let fetchedAt = session.now().getTime();
  let refreshing = false;
  const seed = fetchedAt % 997;
  let shown: ScreenRow[] | undefined;
  try {
    for (let frame = 0; !signal.aborted; frame++) {
      // One column short of the edge: writing the last column can wrap.
      const width = Math.max(1, (stdout.columns ?? 80) - 1);
      const rows = draw(width, stdout.rows ?? 24, frame);
      // Only what changed is written; a resize repaints everything.
      screen.frame(
        `${clear ? `${HOME}${CLEAR_SCREEN}` : ''}${paintRows(shown, rows, { full: clear, moveTo })}`
      );
      shown = rows;
      clear = false;
      if (!refreshing && session.now().getTime() - fetchedAt >= REFRESH_MS) {
        refreshing = true;
        fetchedAt = session.now().getTime();
        void refresh()
          .catch(() => undefined)
          .finally(() => {
            refreshing = false;
          });
      }
      try {
        await session.sleep(1000 / fps, signal);
      } catch {
        break;
      }
    }
  } finally {
    stdin.off('data', onKey);
    stdout.off?.('resize', onResize);
    cooked();
    screen.restore();
  }
  // Ctrl+C as a signal (not a key in raw mode) still exits as cancelled.
  if (session.signal?.aborted) throw new CancelledError();
}
