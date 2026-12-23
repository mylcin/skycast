import type { FileCache } from '../../infra/file-cache.ts';
import { formatNumber } from '../../renderers/format.ts';
import { renderJson } from '../../renderers/json.ts';
import { padEnd } from '../../renderers/text.ts';
import type { Session } from '../session.ts';
import { ageText } from '../stale.ts';

const KB = 1000;

/** `cache info`: where the cached answers are, how many, and how old. */
export async function info(session: Session, cache: FileCache): Promise<void> {
  const { t, render } = session;
  const { entries, bytes, oldest, newest } = await cache.info();
  if (session.json) {
    const iso = (time: number | null) =>
      time === null ? null : new Date(time).toISOString();
    session.out(
      renderJson({
        path: cache.directory,
        entries,
        bytes,
        oldest: iso(oldest),
        newest: iso(newest),
      })
    );
    return;
  }
  const size =
    bytes < KB * KB
      ? `${formatNumber(bytes / KB, 1, t)} kB`
      : `${formatNumber(bytes / KB / KB, 1, t)} MB`;
  const words = t.cli.cacheInfo;
  const rows: [string, string][] = [
    [words.location, cache.directory],
    [words.responses, entries === 0 ? words.none : `${entries} (${size})`],
  ];
  const age = (time: number) => ageText(time, session.now(), t);
  if (newest !== null) rows.push([words.newest, age(newest)]);
  if (oldest !== null && entries > 1) rows.push([words.oldest, age(oldest)]);
  const width = Math.max(...rows.map(([label]) => label.length)) + 2;
  const lines = rows.map(
    ([label, value]) => `${render.paint.dim(padEnd(label, width))}${value}`
  );
  session.out(`${lines.join('\n')}\n`);
}
