import {
  chmodSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConfigError, StorageError } from '../../../src/core/errors.ts';
import { createConfigStore } from '../../../src/infra/config-store.ts';
import { createFileCache } from '../../../src/infra/file-cache.ts';
import { writeFileAtomic } from '../../../src/infra/fs.ts';
import { tempHome } from '../../helpers/cli.ts';

const posix = process.platform !== 'win32';

describe('writeFileAtomic', () => {
  it('creates missing folders and leaves no temporary files', async () => {
    const dir = join(tempHome(), 'a', 'b');
    await writeFileAtomic(join(dir, 'file.json'), '{"ok":true}');
    expect(readFileSync(join(dir, 'file.json'), 'utf8')).toBe('{"ok":true}');
    expect(readdirSync(dir)).toEqual(['file.json']);
  });

  it.runIf(posix)('keeps the file private', async () => {
    const file = join(tempHome(), 'secret.json');
    await writeFileAtomic(file, '{}');
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  it('replaces the whole file', async () => {
    const file = join(tempHome(), 'file.json');
    await writeFileAtomic(file, 'first version, quite long');
    await writeFileAtomic(file, 'second');
    expect(readFileSync(file, 'utf8')).toBe('second');
  });
});

describe('file cache', () => {
  const key = 'ab'.repeat(32);

  it('stores, reads back and clears entries', async () => {
    const cache = createFileCache(join(tempHome(), 'http'));
    expect(await cache.get(key)).toBeNull();
    await cache.set(key, { storedAt: 1000, data: { value: 1 } });
    expect(await cache.get(key)).toEqual({
      storedAt: 1000,
      data: { value: 1 },
    });
    expect(await cache.clear()).toBe(1);
    expect(await cache.get(key)).toBeNull();
  });

  it('treats unreadable entries as misses', async () => {
    const dir = join(tempHome(), 'http');
    const cache = createFileCache(dir);
    await cache.set(key, { storedAt: 1, data: 1 });
    writeFileSync(join(dir, `${key}.json`), '{ not json');
    expect(await cache.get(key)).toBeNull();
    writeFileSync(join(dir, `${key}.json`), '{"v":99,"storedAt":1,"data":1}');
    expect(await cache.get(key)).toBeNull();
  });

  it('refuses keys that could escape the folder', async () => {
    const cache = createFileCache(join(tempHome(), 'http'));
    await expect(
      cache.set('../../etc/passwd', { storedAt: 1, data: 1 })
    ).rejects.toThrow('Invalid cache key');
  });

  it('never touches files that are not its own', async () => {
    const dir = join(tempHome(), 'http');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'users.json'), '{}');
    const cache = createFileCache(dir);
    await cache.set(key, { storedAt: 1, data: 1 });
    expect(await cache.clear()).toBe(1);
    expect(readdirSync(dir)).toEqual(['users.json']);
  });

  it('clears a path that is a file, not a folder, as empty', async () => {
    const file = join(tempHome(), 'plain-file');
    writeFileSync(file, 'x');
    expect(await createFileCache(file).clear()).toBe(0);
  });

  it('clears a folder that does not exist yet', async () => {
    expect(await createFileCache(join(tempHome(), 'missing')).clear()).toBe(0);
  });

  it('counts its own entries, their size and their ages', async () => {
    const dir = join(tempHome(), 'http');
    const cache = createFileCache(dir);
    const none = { entries: 0, bytes: 0, oldest: null, newest: null };
    expect(await cache.info()).toEqual(none);
    await cache.set(key, { storedAt: 5000, data: 1 });
    await cache.set('cd'.repeat(32), { storedAt: 2000, data: 'é' });
    await cache.claim(key);
    writeFileSync(join(dir, 'users.json'), '{}');
    // Counted, since `clear` removes it, but it has no age to tell.
    writeFileSync(join(dir, `${'ef'.repeat(32)}.json`), '{ not json');
    const bytes = readdirSync(dir)
      .filter(name => /^[a-f0-9]{64}\.json$/.test(name))
      .reduce((sum, name) => sum + statSync(join(dir, name)).size, 0);
    expect(await cache.info()).toEqual({
      entries: 3,
      bytes,
      oldest: 2000,
      newest: 5000,
    });
    const file = join(tempHome(), 'plain-file');
    writeFileSync(file, 'x');
    expect(await createFileCache(file).info()).toEqual(none);
  });

  it('prunes week-old entries on the first write', async () => {
    const dir = join(tempHome(), 'http');
    const old = 'cd'.repeat(32);
    await createFileCache(dir).set(old, { storedAt: 1, data: 1 });
    const eightDaysAgo = new Date(Date.now() - 8 * 86_400_000);
    utimesSync(join(dir, `${old}.json`), eightDaysAgo, eightDaysAgo);
    await createFileCache(dir).set(key, { storedAt: 2, data: 2 });
    expect(readdirSync(dir)).toEqual([`${key}.json`]);
  });

  describe('refresh claims', () => {
    const at = (iso: string) => () => new Date(iso);

    it('lets one refresh start every two minutes', async () => {
      const dir = join(tempHome(), 'http');
      const claim = (iso: string) => createFileCache(dir, at(iso)).claim(key);
      expect(await claim('2026-09-27T12:00:00Z')).toBe(true);
      expect(await claim('2026-09-27T12:01:59Z')).toBe(false);
      expect(await claim('2026-09-27T12:02:00Z')).toBe(true);
      // A claim from the future (the clock moved back) doesn't block.
      expect(await claim('2026-09-27T11:00:00Z')).toBe(true);
    });

    it('are removed with the entries but not counted', async () => {
      const dir = join(tempHome(), 'http');
      const cache = createFileCache(dir);
      await cache.set(key, { storedAt: 1000, data: {} });
      await cache.claim(key);
      expect(readdirSync(dir).sort()).toEqual([
        `${key}.json`,
        `${key}.refresh`,
      ]);
      expect(await cache.clear()).toBe(1);
      expect(readdirSync(dir)).toEqual([]);
    });
  });
});

describe('config store', () => {
  const file = () => join(tempHome(), 'config.json');
  const paris = {
    name: 'Paris',
    latitude: 48.85,
    longitude: 2.35,
    countryCode: 'FR',
  };

  it('starts empty when there is no file', async () => {
    expect(await createConfigStore(file()).load()).toEqual({ favorites: [] });
  });

  it('round-trips settings and favourites', async () => {
    const store = createConfigStore(file());
    await store.update(() => ({
      city: paris,
      units: 'imperial',
      lang: 'tr',
      animation: 'always',
      theme: 'light',
      favorites: [paris],
    }));
    expect(await store.load()).toEqual({
      city: paris,
      units: 'imperial',
      lang: 'tr',
      animation: 'always',
      theme: 'light',
      favorites: [paris],
    });
    expect(JSON.parse(readFileSync(store.path, 'utf8'))).toMatchObject({
      version: 1,
    });
  });

  it('ignores keys from newer versions', async () => {
    const path = file();
    writeFileSync(
      path,
      JSON.stringify({ version: 1, favorites: [], font: 'mono' })
    );
    expect(await createConfigStore(path).load()).toEqual({ favorites: [] });
  });

  it('keeps keys from newer versions when it writes', async () => {
    const path = file();
    const newer = { font: 'serif', status: { format: '{temp}' } };
    writeFileSync(
      path,
      JSON.stringify({ version: 1, units: 'imperial', favorites: [], ...newer })
    );
    const store = createConfigStore(path);
    await store.update(config => ({ ...config, lang: 'tr' }));
    await store.update(config => ({ favorites: config.favorites }));
    await store.update(config => ({
      ...config,
      favorites: [...config.favorites, paris],
    }));
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({
      version: 1,
      favorites: [paris],
      ...newer,
    });
  });

  it('clears keys from newer versions on reset, like every setting', async () => {
    const path = file();
    writeFileSync(
      path,
      JSON.stringify({ version: 1, favorites: [paris], font: 'serif' })
    );
    await createConfigStore(path).reset();
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual({
      version: 1,
      favorites: [paris],
    });
  });

  it('explains what is wrong with a broken file', async () => {
    const path = file();
    writeFileSync(path, '{ "units": ');
    await expect(createConfigStore(path).load()).rejects.toMatchObject({
      problem: 'invalid-json',
    });
    writeFileSync(path, JSON.stringify({ units: 'kelvin' }));
    const error = (await createConfigStore(path)
      .load()
      .catch((e: unknown) => e)) as ConfigError;
    expect(error).toBeInstanceOf(ConfigError);
    expect(error).toMatchObject({
      path,
      problem: 'invalid-value',
      detail: 'units',
    });
  });

  it('accepts a byte order mark', async () => {
    const path = file();
    writeFileSync(path, '\uFEFF{"units":"imperial","favorites":[]}');
    expect(await createConfigStore(path).load()).toEqual({
      units: 'imperial',
      favorites: [],
    });
  });

  it('salvages what still validates', async () => {
    const path = file();
    writeFileSync(
      path,
      JSON.stringify({
        units: 'Metric',
        lang: 'tr',
        animation: 'always',
        theme: 'neon',
        favorites: [paris, { name: 'x' }],
      })
    );
    expect(await createConfigStore(path).salvage()).toEqual({
      config: { lang: 'tr', animation: 'always', favorites: [paris] },
      dropped: ['units', 'theme', 'favorites.1'],
    });
  });

  it('serializes concurrent updates', async () => {
    const store = createConfigStore(file());
    const places = Array.from({ length: 8 }, (_, i) => ({
      ...paris,
      latitude: i,
    }));
    await Promise.all(
      places.map(place =>
        createConfigStore(store.path).update(config => ({
          ...config,
          favorites: [...config.favorites, place],
        }))
      )
    );
    expect((await store.load()).favorites).toHaveLength(8);
  });

  it('takes over a lock left by a crash without letting two writers in', async () => {
    const store = createConfigStore(file());
    const lock = `${store.path}.lock`;
    writeFileSync(lock, '');
    const aMinuteAgo = new Date(Date.now() - 60_000);
    utimesSync(lock, aMinuteAgo, aMinuteAgo);
    const places = Array.from({ length: 8 }, (_, i) => ({
      ...paris,
      latitude: i,
    }));
    await Promise.all(
      places.map(place =>
        createConfigStore(store.path).update(config => ({
          ...config,
          favorites: [...config.favorites, place],
        }))
      )
    );
    expect((await store.load()).favorites).toHaveLength(8);
    expect(readdirSync(dirname(store.path))).toEqual(['config.json']);
  });

  it('resets settings but keeps favourites', async () => {
    const store = createConfigStore(file());
    await store.update(() => ({ units: 'imperial', favorites: [paris] }));
    expect(await store.reset()).toEqual({ favorites: 1 });
    expect(await store.load()).toEqual({ favorites: [paris] });
  });

  it('backs up a file that is not JSON instead of deleting it', async () => {
    const path = file();
    writeFileSync(path, 'not json');
    expect(await createConfigStore(path).reset()).toEqual({
      favorites: 0,
      backup: `${path}.bak`,
    });
    expect(readFileSync(`${path}.bak`, 'utf8')).toBe('not json');
    expect(await createConfigStore(path).load()).toEqual({ favorites: [] });
  });

  it("refuses to reset a folder in the file's place", async () => {
    const path = file();
    mkdirSync(path);
    await expect(createConfigStore(path).reset()).rejects.toMatchObject({
      problem: 'not-a-file',
    });
  });

  it.runIf(posix)(
    'writes through a symlink instead of replacing it',
    async () => {
      const home = tempHome();
      const real = join(home, 'dotfiles.json');
      writeFileSync(real, '{"favorites":[]}');
      const link = join(home, 'config.json');
      symlinkSync(real, link);
      await createConfigStore(link).update(config => ({
        ...config,
        units: 'imperial',
      }));
      expect(lstatSync(link).isSymbolicLink()).toBe(true);
      expect(JSON.parse(readFileSync(real, 'utf8'))).toMatchObject({
        units: 'imperial',
      });
    }
  );

  it.runIf(posix && process.getuid?.() !== 0)(
    'reports an unwritable folder as a storage error',
    async () => {
      const dir = join(tempHome(), 'locked');
      mkdirSync(dir);
      chmodSync(dir, 0o500);
      const error = await createConfigStore(join(dir, 'config.json'))
        .update(config => config)
        .catch((e: unknown) => e);
      chmodSync(dir, 0o700);
      expect(error).toBeInstanceOf(StorageError);
    }
  );
});
