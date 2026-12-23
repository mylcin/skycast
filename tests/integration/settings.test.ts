import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { http as mock, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  FORECAST_URL,
  GEOCODING_URL,
} from '../../src/providers/open-meteo/index.ts';
import { mockApi } from '../helpers/api.ts';
import { fixture } from '../helpers/fixtures.ts';
import { runCli, tempHome } from '../helpers/cli.ts';
import { server } from '../helpers/msw.ts';

/** Several runs sharing one home, like one person using the tool. */
function user() {
  const home = tempHome();
  return {
    home,
    run: (argv: string[], env: Record<string, string> = {}, now?: Date) =>
      runCli(argv, { home, env, ...(now && { hooks: { now: () => now } }) }),
    configFile: join(home, 'config', 'config.json'),
  };
}

describe('config', () => {
  it('lists defaults, then saved values', async () => {
    mockApi();
    const me = user();
    expect((await me.run(['config'])).stdout).toBe(
      [
        'city       not set',
        'units      metric (automatic)',
        'lang       en (automatic)',
        'animation  on (automatic)',
        'theme      dark (automatic)',
        'picture    on (automatic)',
        '',
      ].join('\n')
    );
    await me.run(['config', 'set', 'city', 'Istanbul']);
    await me.run(['config', 'set', 'units', 'imperial']);
    expect((await me.run(['config', 'list'])).stdout).toBe(
      [
        'city       Istanbul, Türkiye',
        'units      imperial',
        'lang       en (automatic)',
        'animation  on (automatic)',
        'theme      dark (automatic)',
        'picture    on (automatic)',
        '',
      ].join('\n')
    );
    expect(
      JSON.parse((await me.run(['config', '--json'])).stdout)
    ).toMatchObject({
      city: { value: { name: 'Istanbul', countryCode: 'TR' }, source: 'saved' },
      units: { value: 'imperial', source: 'saved' },
      lang: { value: 'en', source: 'automatic' },
      animation: { value: 'on', source: 'automatic' },
      theme: { value: 'dark', source: 'automatic' },
      picture: { value: 'on', source: 'automatic' },
    });
  });

  it('keeps the picture setting below SKYCAST_PICTURE', async () => {
    const me = user();
    const get = async (env = {}) =>
      (await me.run(['config', 'get', 'picture'], env)).stdout;
    expect((await me.run(['config', 'set', 'picture', 'off'])).code).toBe(0);
    expect(await get()).toBe('off\n');
    expect(await get({ SKYCAST_PICTURE: '1' })).toBe(
      'on (from SKYCAST_PICTURE)\n'
    );
    // Setting or unsetting another one keeps it.
    await me.run(['config', 'set', 'theme', 'light']);
    await me.run(['config', 'unset', 'theme']);
    expect(await get()).toBe('off\n');
    await me.run(['config', 'unset', 'picture']);
    expect(await get()).toBe('on (automatic)\n');
    const bad = await me.run(['config', 'set', 'picture', 'maybe']);
    expect(bad.code).toBe(2);
    expect(bad.stderr).toContain('on, off');
  });

  it('turns animation off and on, below SKYCAST_ANIMATION', async () => {
    const me = user();
    expect((await me.run(['config', 'set', 'animation', 'off'])).code).toBe(0);
    expect((await me.run(['config', 'get', 'animation'])).stdout).toBe('off\n');
    expect(
      (await me.run(['config', 'get', 'animation'], { SKYCAST_ANIMATION: '1' }))
        .stdout
    ).toBe('on (from SKYCAST_ANIMATION)\n');
    // Every time, not only when the weather is new.
    expect((await me.run(['config', 'set', 'animation', 'always'])).code).toBe(
      0
    );
    expect((await me.run(['config', 'get', 'animation'])).stdout).toBe(
      'always\n'
    );
    const bad = await me.run(['config', 'set', 'animation', 'maybe']);
    expect(bad.code).toBe(2);
    expect(bad.stderr).toContain('on, always, off');
    await me.run(['config', 'unset', 'animation']);
    expect((await me.run(['config', 'get', 'animation'])).stdout).toBe(
      'on (automatic)\n'
    );
  });

  it('picks the theme: SKYCAST_THEME, then the setting, then COLORFGBG', async () => {
    const me = user();
    const theme = async (env: Record<string, string> = {}) =>
      (await me.run(['config', 'get', 'theme'], env)).stdout;
    expect(await theme()).toBe('dark (automatic)\n');
    // What the terminal says, where it says anything.
    expect(await theme({ COLORFGBG: '0;15' })).toBe('light (from COLORFGBG)\n');
    expect(
      JSON.parse(
        (
          await me.run(['config', 'get', 'theme', '--json'], {
            COLORFGBG: '0;15',
          })
        ).stdout
      )
    ).toMatchObject({ theme: { value: 'light', source: 'automatic' } });
    expect((await me.run(['config', 'set', 'theme', 'light'])).code).toBe(0);
    expect(await theme({ COLORFGBG: '15;0' })).toBe('light\n');
    expect(await theme({ SKYCAST_THEME: 'dark' })).toBe(
      'dark (from SKYCAST_THEME)\n'
    );
    const bad = await me.run(['config', 'set', 'theme', 'solarized']);
    expect(bad.code).toBe(2);
    expect(bad.stderr).toContain('dark, light');
    await me.run(['config', 'unset', 'theme']);
    expect(await theme()).toBe('dark (automatic)\n');
  });

  it('uses the saved place and units when none are given', async () => {
    mockApi();
    const me = user();
    await me.run(['config', 'set', 'city', 'Istanbul']);
    await me.run(['config', 'set', 'units', 'imperial']);
    const { stdout } = await me.run(['now', '--compact']);
    expect(stdout).toBe('Istanbul, TR  67°F  Overcast  ↙ 11 mph NE  78%\n');
    expect(
      (await me.run(['now', '--compact', '--units', 'metric'])).stdout
    ).toContain('19°C');
  });

  it('uses the saved language, below --lang', async () => {
    mockApi();
    const me = user();
    await me.run(['config', 'set', 'lang', 'tr']);
    expect((await me.run(['now', 'Istanbul'])).stdout).toContain('Nem');
    expect((await me.run(['--help'])).stdout).toContain('Kullanım:');
    expect(
      (await me.run(['now', 'Istanbul', '--lang', 'en'])).stdout
    ).toContain('Humidity');
  });

  it('gets, unsets and validates settings', async () => {
    const me = user();
    await me.run(['config', 'set', 'lang', 'tr']);
    expect((await me.run(['config', 'get', 'lang'])).stdout).toBe('tr\n');
    await me.run(['config', 'unset', 'lang']);
    expect((await me.run(['config', 'get', 'lang'])).stdout).toBe(
      'en (automatic)\n'
    );

    const bad = await me.run(['config', 'set', 'units', 'kelvin']);
    expect(bad.code).toBe(2);
    expect(bad.stderr).toContain(
      '“kelvin” is not a valid units. Use one of: metric, imperial.'
    );
    const unknown = await me.run(['config', 'set', 'font', 'serif']);
    expect(unknown.code).toBe(2);
  });

  it('prints where settings live', async () => {
    const me = user();
    expect((await me.run(['config', 'path'])).stdout.trim()).toBe(
      me.configFile
    );
  });

  it('refuses to guess with a broken file, and reset repairs it', async () => {
    mockApi();
    const me = user();
    await me.run(['config', 'set', 'units', 'metric']);
    writeFileSync(me.configFile, '{ broken');
    const broken = await me.run(['now', 'Istanbul']);
    expect(broken.code).toBe(1);
    expect(broken.stderr).toContain(
      `The settings file ${me.configFile} is not valid JSON`
    );
    expect(broken.stderr).not.toContain('--verbose');

    expect((await me.run(['config', 'path'])).code).toBe(0);
    expect((await me.run(['--help'])).code).toBe(0);
    const reset = await me.run(['config', 'reset']);
    expect(reset.code).toBe(0);
    expect((await me.run(['now', 'Istanbul'])).code).toBe(0);
  });

  it('keeps favourites through a reset', async () => {
    mockApi();
    const me = user();
    await me.run(['fav', 'add', 'Istanbul']);
    await me.run(['config', 'set', 'units', 'imperial']);
    await me.run(['config', 'reset']);
    const saved = JSON.parse(readFileSync(me.configFile, 'utf8')) as {
      units?: string;
      favorites: unknown[];
    };
    expect(saved.units).toBeUndefined();
    expect(saved.favorites).toHaveLength(1);
  });
});

describe('favourites', () => {
  it('adds, lists and removes by number or name', async () => {
    mockApi();
    const me = user();
    expect((await me.run(['fav'])).stdout).toContain('No favourites yet');
    expect((await me.run(['fav', 'add', 'Istanbul'])).stdout).toBe(
      'Added Istanbul, Türkiye to favourites.\n'
    );
    await me.run(['fav', 'add', 'Paris, France']);
    await me.run(['fav', 'add', 'New York']);
    expect((await me.run(['fav', 'list'])).stdout).toBe(
      '1  Istanbul, Türkiye\n2  Paris, Île-de-France Region, France\n3  New York, United States\n'
    );
    expect((await me.run(['fav', 'rm', '2'])).stdout).toBe(
      'Removed Paris, Île-de-France Region, France from favourites.\n'
    );
    expect((await me.run(['fav', 'remove', 'new york'])).stdout).toContain(
      'Removed New York'
    );
    expect((await me.run(['fav', 'ls'])).stdout).toBe('1  Istanbul, Türkiye\n');
  });

  it('does not add the same place twice', async () => {
    mockApi();
    const me = user();
    await me.run(['fav', 'add', 'Istanbul']);
    expect((await me.run(['fav', 'add', 'istanbul'])).stdout).toBe(
      'Istanbul, Türkiye is already a favourite.\n'
    );
  });

  it('explains a reference that matches nothing', async () => {
    const me = user();
    const missing = await me.run(['fav', 'rm', '4']);
    expect(missing.code).toBe(2);
    expect(missing.stderr).toContain('No favourite matches “4”');
  });

  it('asks for the number when a name matches several', async () => {
    const me = user();
    const springfield = (region: string, latitude: number) => ({
      name: 'Springfield',
      region,
      latitude,
      longitude: -90,
      countryCode: 'US',
    });
    mkdirSync(join(me.home, 'config'), { recursive: true });
    writeFileSync(
      me.configFile,
      JSON.stringify({
        favorites: [
          springfield('Illinois', 39.8),
          springfield('Missouri', 37.2),
        ],
      })
    );
    const result = await me.run(['fav', 'rm', 'Springfield']);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('More than one favourite matches');
  });

  it('lists favourites as JSON', async () => {
    mockApi();
    const me = user();
    await me.run(['fav', 'add', 'Istanbul']);
    expect(JSON.parse((await me.run(['fav', '--json'])).stdout)).toMatchObject({
      schemaVersion: 1,
      favorites: [{ name: 'Istanbul' }],
    });
  });
});

describe('plain skycast', () => {
  it('explains how to set it up when there is nothing saved', async () => {
    const { code, stdout } = await runCli([]);
    expect(code).toBe(0);
    expect(stdout).toMatch(/^Set a default place/);
    expect(stdout).toContain('Usage: skycast');
  });

  it('shows the default place, then favourites, in one request', async () => {
    const log = mockApi();
    const me = user();
    await me.run(['config', 'set', 'city', 'Istanbul']);
    await me.run(['fav', 'add', 'Paris, France']);
    await me.run(['fav', 'add', 'Istanbul']);
    log.forecast.length = 0;
    const { code, stdout } = await me.run([]);
    expect(code).toBe(0);
    expect(log.forecast).toHaveLength(1);
    expect(log.forecast[0]?.get('latitude')?.split(',')).toHaveLength(2);
    expect(stdout).toContain('Istanbul, Türkiye');
    expect(stdout).toContain('Paris, FR');
    expect(stdout.match(/Data: Open-Meteo/g)).toHaveLength(1);
  });

  it('shows a single favourite in full', async () => {
    mockApi();
    const me = user();
    await me.run(['fav', 'add', 'Istanbul']);
    expect((await me.run([])).stdout).toContain('feels like');
  });

  it('has compact and JSON forms', async () => {
    mockApi();
    const me = user();
    await me.run(['config', 'set', 'city', 'Istanbul']);
    await me.run(['fav', 'add', 'Paris, France']);
    expect(
      (await me.run(['--compact'])).stdout.trim().split('\n')
    ).toHaveLength(2);
    const json = JSON.parse((await me.run(['--json'])).stdout) as {
      city: { location: { name: string } };
      favorites: unknown[];
    };
    expect(json.city.location.name).toBe('Istanbul');
    expect(json.favorites).toHaveLength(1);
  });
});

describe('a place from the time zone', () => {
  const ISTANBUL = { TZ: 'Europe/Istanbul' };
  const NOTICE =
    'No place given: showing Istanbul, Türkiye, from your time zone (Europe/Istanbul). Set yours with “skycast config set city <place>”.';

  it('shows the place the zone is named after, and says so', async () => {
    const log = mockApi();
    const { code, stdout, stderr } = await runCli([], { env: ISTANBUL });
    expect(code).toBe(0);
    expect(stdout).toContain('Istanbul, Türkiye');
    expect(stdout).toContain('feels like');
    expect(stdout).not.toContain('Usage: skycast');
    expect(stderr).toBe(`${NOTICE}\n`);
    expect(log.geocoding.map(params => params.get('name'))).toEqual([
      'Istanbul',
    ]);
  });

  it('serves the commands that need a place too', async () => {
    mockApi();
    for (const command of ['now', 'forecast', 'hourly', 'air']) {
      const { code, stdout, stderr } = await runCli([command], {
        env: ISTANBUL,
      });
      expect(code, command).toBe(0);
      expect(stdout, command).toContain('Istanbul');
      expect(stderr, command).toBe(`${NOTICE}\n`);
    }
  });

  it('says it in the chosen language', async () => {
    mockApi();
    const { stdout, stderr } = await runCli(['--lang', 'tr'], {
      env: ISTANBUL,
    });
    expect(stdout).toContain('hissedilen');
    expect(stderr).toBe(
      'Yer verilmedi: saat diliminize (Europe/Istanbul) göre İstanbul, Türkiye gösteriliyor. Kendi yerinizi “skycast config set city <yer>” ile seçin.\n'
    );
  });

  it('never overrides a saved place', async () => {
    const log = mockApi();
    const me = user();
    await me.run(['config', 'set', 'city', 'Paris, France']);
    log.geocoding.length = 0;
    const { stdout, stderr } = await me.run(['forecast'], ISTANBUL);
    expect(stdout).toContain('Paris');
    expect(stderr).toBe('');
    expect(log.geocoding).toEqual([]);
  });

  it('leaves programs to name the place', async () => {
    const log = mockApi();
    const json = await runCli(['--json'], { env: ISTANBUL });
    expect(JSON.parse(json.stdout)).toEqual({
      schemaVersion: 1,
      city: null,
      favorites: [],
    });
    const now = await runCli(['now', '--json'], { env: ISTANBUL });
    expect(now.code).toBe(2);
    const line = await runCli(['now', '--format', '{temp}'], {
      env: ISTANBUL,
    });
    expect(line.code).toBe(2);
    expect(line.stdout).toBe('');
    expect(log.geocoding).toEqual([]);
  });

  it('falls back to the setup help when the zone gives nothing', async () => {
    mockApi();
    // No zone, no place in the zone's name, nothing found by that name.
    for (const zone of [':', 'UTC', 'Etc/GMT-3', 'Asia/Kolkata']) {
      const { code, stdout, stderr } = await runCli([], { env: { TZ: zone } });
      expect(code, zone).toBe(0);
      expect(stdout, zone).toMatch(/^Set a default place/);
      expect(stderr, zone).toBe('');
    }
    const forecast = await runCli(['forecast'], {
      env: { TZ: 'Asia/Kolkata' },
    });
    expect(forecast.code).toBe(2);
    expect(forecast.stderr).toContain('config set city');
  });

  it('falls back when the search fails, and explains with --verbose', async () => {
    server.use(mock.get(GEOCODING_URL, () => HttpResponse.error()));
    const { code, stdout, stderr } = await runCli(['--verbose'], {
      env: ISTANBUL,
    });
    expect(code).toBe(0);
    expect(stdout).toMatch(/^Set a default place/);
    expect(stderr).toContain(
      'no place to show for the time zone Europe/Istanbul'
    );
  });

  it('stops on Ctrl+C while it looks', async () => {
    const controller = new AbortController();
    server.use(
      mock.get(GEOCODING_URL, () => {
        controller.abort();
        return HttpResponse.json(fixture('geo-istanbul-en'));
      })
    );
    const { code, stdout } = await runCli([], {
      env: ISTANBUL,
      signal: controller.signal,
    });
    expect(code).toBe(130);
    expect(stdout).toBe('');
  });
});

describe('cache', () => {
  it('answers repeat requests from disk', async () => {
    const log = mockApi();
    const me = user();
    await me.run(['now', 'Istanbul']);
    await me.run(['now', 'Istanbul']);
    expect(log.geocoding).toHaveLength(1);
    expect(log.forecast).toHaveLength(1);
  });

  it('--no-cache always asks the API', async () => {
    const log = mockApi();
    const me = user();
    await me.run(['now', 'Istanbul']);
    await me.run(['now', 'Istanbul', '--no-cache']);
    expect(log.forecast).toHaveLength(2);
  });

  it('shows recent data with a notice when offline', async () => {
    mockApi();
    const me = user();
    await me.run(['now', 'Istanbul'], {}, new Date('2026-09-26T21:30:00Z'));
    server.use(
      mock.get(FORECAST_URL, () => HttpResponse.error()),
      mock.get(GEOCODING_URL, () => HttpResponse.error())
    );
    const offline = await me.run(
      ['now', 'Istanbul'],
      {},
      new Date('2026-09-26T22:05:00Z')
    );
    expect(offline.code).toBe(0);
    expect(offline.stdout).toContain('Istanbul, Türkiye');
    expect(offline.stderr).toMatch(
      /Offline: showing data from \d\d:\d\d \(35 minutes ago\)\./
    );
  });

  it('gives up on data older than a day', async () => {
    mockApi();
    const me = user();
    await me.run(
      ['now', '--lat', '41', '--lon', '29'],
      {},
      new Date('2026-09-26T21:30:00Z')
    );
    server.use(mock.get(FORECAST_URL, () => HttpResponse.error()));
    const later = await me.run(
      ['now', '--lat', '41', '--lon', '29'],
      {},
      new Date('2026-09-28T21:30:00Z')
    );
    expect(later.code).toBe(4);
  });

  it('clears and locates the cache', async () => {
    mockApi();
    const me = user();
    await me.run(['now', 'Istanbul']);
    expect((await me.run(['cache', 'path'])).stdout.trim()).toBe(
      join(me.home, 'cache', 'http')
    );
    // The place, the forecast and the air quality.
    expect((await me.run(['cache', 'clear'])).stdout).toBe(
      'Removed 3 cached responses.\n'
    );
    expect((await me.run(['cache', 'clear'])).stdout).toBe(
      'Removed 0 cached responses.\n'
    );
  });

  it('says how much is cached and how old it is', async () => {
    mockApi();
    const me = user();
    const http = join(me.home, 'cache', 'http');
    const at = (iso: string) => new Date(iso);
    const empty = await me.run(['cache', 'info']);
    expect(empty.stdout).toBe(`Location   ${http}\nResponses  none\n`);
    await me.run(['now', 'Istanbul'], {}, at('2026-09-26T21:30:00Z'));
    await me.run(['now', 'Paris, France'], {}, at('2026-09-26T21:55:00Z'));
    const now = at('2026-09-27T01:00:00Z');
    const { stdout } = await me.run(['cache', 'info'], {}, now);
    expect(stdout).toMatch(/^Responses {2}6 \(\d+(\.\d)? kB\)$/m);
    expect(stdout).toMatch(/^Newest {5}3 hours ago$/m);
    expect(stdout).toMatch(/^Oldest {5}4 hours ago$/m);
    const turkish = await me.run(['cache', 'info', '--lang', 'tr'], {}, now);
    expect(turkish.stdout).toMatch(/^En eski {3}4 saat önce$/m);
    const json = JSON.parse(
      (await me.run(['cache', 'info', '--json'], {}, now)).stdout
    ) as Record<string, unknown>;
    expect(json).toMatchObject({
      schemaVersion: 1,
      path: http,
      entries: 6,
      oldest: '2026-09-26T21:30:00.000Z',
      newest: '2026-09-26T21:55:00.000Z',
    });
    expect(json.bytes).toBeGreaterThan(1000);
    // Asking changed nothing.
    expect((await me.run(['cache', 'clear', '--json'])).stdout).toContain(
      '"cleared": 6'
    );
  });

  it('still works when the cache folder cannot be written', async () => {
    mockApi();
    const me = user();
    const blocked = join(me.home, 'blocked');
    writeFileSync(blocked, 'a file, not a folder');
    const result = await runCli(['now', 'Istanbul'], {
      env: { SKYCAST_CACHE_DIR: blocked },
      hooks: { now: () => new Date('2026-09-26T21:30:00Z') },
    });
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('Istanbul, Türkiye');
  });
});
