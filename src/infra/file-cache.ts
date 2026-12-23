import { readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { Cache, CacheEntry } from './cache.ts';
import { StorageError } from '../core/errors.ts';
import { errorCode, isMissing, writeFileAtomic } from './fs.ts';

const VERSION = 1;
/** Entries older than this are deleted now and then; none is useful by then. */
const MAX_AGE_MS = 7 * 86_400_000;
const KEY = /^[a-f0-9]{16,128}$/;
/** A background refresh is given this long before another may start. */
const CLAIM_MS = 2 * 60_000;

const named = (name: string, extension: string): boolean =>
  name.endsWith(extension) && KEY.test(name.slice(0, -extension.length));
/** Only our own entries: the folder may hold other people's files. */
const isEntry = (name: string): boolean => named(name, '.json');
/** A note that an entry is being refreshed (see claim). */
const isClaim = (name: string): boolean => named(name, '.refresh');

/** What is in the cache, for `skycast cache info`. */
export interface CacheInfo {
  readonly entries: number;
  readonly bytes: number;
  /** When the oldest and the newest answer came, in epoch milliseconds. */
  readonly oldest: number | null;
  readonly newest: number | null;
}

export interface FileCache extends Cache {
  readonly directory: string;
  info(): Promise<CacheInfo>;
  /**
   * Notes that an entry is being refreshed in the background. False when
   * another process did so in the last two minutes, so a status bar that
   * polls every second still starts one refresh at a time.
   */
  claim(key: string): Promise<boolean>;
}

/**
 * One JSON file per response, named by the request's hash. Reads that fail
 * for any reason count as a miss: the cache is only ever an optimisation.
 */
export function createFileCache(
  directory: string,
  now: () => Date = () => new Date()
): FileCache {
  const file = (key: string, extension = '.json'): string => {
    if (!KEY.test(key)) throw new Error(`Invalid cache key: ${key}`);
    return join(directory, `${key}${extension}`);
  };
  let pruned = false;

  async function prune(): Promise<void> {
    pruned = true;
    const cutoff = now().getTime() - MAX_AGE_MS;
    const names = await readdir(directory).catch(() => []);
    await Promise.all(
      names
        .filter(name => isEntry(name) || isClaim(name))
        .map(async name => {
          const path = join(directory, name);
          const info = await stat(path).catch(() => null);
          if (info && info.mtimeMs < cutoff) await rm(path, { force: true });
        })
    );
  }

  /** Every file name in the folder; none when there is no folder. */
  async function list(): Promise<string[]> {
    try {
      return await readdir(directory);
    } catch (error) {
      // Nothing there, or not a folder: nothing of ours in it.
      if (isMissing(error) || errorCode(error) === 'ENOTDIR') return [];
      throw new StorageError(directory, errorCode(error) ?? 'EIO', {
        cause: error,
      });
    }
  }

  return {
    directory,
    async info() {
      const names = (await list()).filter(isEntry);
      const found = await Promise.all(
        names.map(async name => {
          // Another process may delete an entry meanwhile: then it's gone.
          const info = await stat(join(directory, name)).catch(() => null);
          const entry = await this.get(name.slice(0, -'.json'.length));
          return info && { bytes: info.size, storedAt: entry?.storedAt };
        })
      );
      const entries = found.filter(entry => entry !== null);
      const times = entries.flatMap(({ storedAt }) => storedAt ?? []);
      return {
        entries: entries.length,
        bytes: entries.reduce((sum, { bytes }) => sum + bytes, 0),
        oldest: times.length > 0 ? Math.min(...times) : null,
        newest: times.length > 0 ? Math.max(...times) : null,
      };
    },
    async get(key) {
      try {
        const body: unknown = JSON.parse(await readFile(file(key), 'utf8'));
        if (
          typeof body === 'object' &&
          body !== null &&
          'v' in body &&
          body.v === VERSION &&
          'storedAt' in body &&
          typeof body.storedAt === 'number' &&
          'data' in body
        ) {
          return {
            storedAt: body.storedAt,
            data: body.data,
          } satisfies CacheEntry;
        }
        return null;
      } catch {
        return null;
      }
    },
    async set(key, entry) {
      await writeFileAtomic(
        file(key),
        JSON.stringify({
          v: VERSION,
          storedAt: entry.storedAt,
          data: entry.data,
        })
      );
      if (!pruned) await prune().catch(() => undefined);
    },
    async claim(key) {
      const path = file(key, '.refresh');
      const at = now().getTime();
      const since = Number(await readFile(path, 'utf8').catch(() => ''));
      // A claim from the future (a clock change) doesn't block forever.
      if (since > 0 && at >= since && at - since < CLAIM_MS) return false;
      await writeFileAtomic(path, String(at));
      return true;
    },
    async clear() {
      const names = await list();
      const entries = names.filter(isEntry);
      try {
        await Promise.all(
          [...entries, ...names.filter(isClaim)].map(name =>
            rm(join(directory, name), { force: true })
          )
        );
      } catch (error) {
        throw new StorageError(directory, errorCode(error) ?? 'EIO', {
          cause: error,
        });
      }
      return entries.length;
    },
  };
}
