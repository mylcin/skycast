import { http as mock, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { AIR_QUALITY_URL } from '../../src/providers/open-meteo/index.ts';
import { mockApi } from '../helpers/api.ts';
import { runCli, tempHome } from '../helpers/cli.ts';
import { server } from '../helpers/msw.ts';

/** 08:30 in Istanbul on 14 December, when the air fixture was saved. */
const hooks = { now: () => new Date('2026-12-14T05:30:00Z') };

function failAir(status = 500): void {
  server.use(
    mock.get(AIR_QUALITY_URL, () =>
      HttpResponse.json({ error: true, reason: 'down' }, { status })
    )
  );
}

describe('skycast air', () => {
  it('shows the index, pollutants, the next two days and pollen', async () => {
    const log = mockApi();
    const { code, stdout, stderr } = await runCli(['air', 'Istanbul'], {
      hooks,
    });
    expect(code).toBe(0);
    expect(stderr).toBe('');
    expect(stdout).toContain('Air quality');
    expect(stdout).toContain('Moderate\nEAQI 52 · US AQI 119');
    expect(stdout).toContain('PM2.5 32.0 µg/m³');
    expect(stdout).toContain(
      'Today     Extremely poor · peak EAQI 122 at 23:00'
    );
    expect(stdout).toContain('No pollen in the air.');
    expect(stdout).toContain('CAMS (Copernicus)');
    expect(log.air).toHaveLength(1);
    expect(log.forecast).toHaveLength(0);
  });

  it('uses the default place, the language and the units', async () => {
    mockApi();
    const home = tempHome();
    await runCli(['config', 'set', 'city', 'Istanbul'], { home });
    const { stdout } = await runCli(
      ['air', '--lang', 'tr', '--units', 'imperial'],
      { home, hooks }
    );
    expect(stdout).toContain('Hassas gruplar için sağlıksız\nABD AQI 119');
  });

  it('prints JSON and a compact line', async () => {
    mockApi();
    const json = await runCli(['air', 'Istanbul', '--json'], { hooks });
    const parsed = JSON.parse(json.stdout) as Record<string, unknown>;
    expect(parsed).toMatchObject({
      schemaVersion: 1,
      location: { name: 'Istanbul' },
      current: { europeanAqi: { value: 52, level: 'moderate' } },
      meta: { cached: false, stale: false },
      attribution: [{ text: expect.stringContaining('CAMS') as string }],
    });
    const compact = await runCli(['air', 'Istanbul', '-c'], { hooks });
    expect(compact.stdout).toBe('Istanbul  Air quality moderate · EAQI 52\n');
  });

  it('fails like the other commands when the service does', async () => {
    mockApi();
    failAir(400);
    const { code, stderr } = await runCli(['air', 'Istanbul'], { hooks });
    expect(code).not.toBe(0);
    expect(stderr).toContain('down');
  });

  it('checks SKYCAST_AIR_QUALITY_URL', async () => {
    const { code, stderr } = await runCli(['air', 'Istanbul'], {
      env: { SKYCAST_AIR_QUALITY_URL: 'air.example' },
    });
    expect(code).toBe(2);
    expect(stderr).toContain(
      'SKYCAST_AIR_QUALITY_URL must be a full http(s) URL'
    );
  });
});

describe('air quality in now', () => {
  it('adds a line and the CAMS credit, fetched alongside the forecast', async () => {
    const log = mockApi();
    const { stdout } = await runCli(['now', 'Istanbul'], { hooks });
    expect(stdout).toContain('Air quality moderate · EAQI 52');
    expect(stdout).toContain('CAMS');
    expect(log.air).toHaveLength(1);
    expect(log.forecast).toHaveLength(1);
  });

  it('adds air to JSON, or null when it failed', async () => {
    mockApi();
    const ok = JSON.parse(
      (await runCli(['now', 'Istanbul', '--json'], { hooks })).stdout
    ) as {
      air: { current: { usAqi: { value: number } } };
    };
    expect(ok.air.current.usAqi.value).toBe(119);
    failAir();
    const failed = JSON.parse(
      (await runCli(['now', 'Istanbul', '--json'], { hooks })).stdout
    ) as {
      air: unknown;
      current: unknown;
    };
    expect(failed.air).toBeNull();
    expect(failed.current).not.toBeNull();
  });

  it('leaves the line out quietly when the request fails', async () => {
    mockApi();
    failAir();
    const quiet = await runCli(['now', 'Istanbul'], { hooks });
    expect(quiet.code).toBe(0);
    expect(quiet.stderr).toBe('');
    expect(quiet.stdout).not.toContain('Air ');
    expect(quiet.stdout).not.toContain('CAMS');
    const verbose = await runCli(['now', 'Istanbul', '--verbose'], { hooks });
    expect(verbose.stderr).toContain('air quality left out');
  });

  it('is not asked for by status lines or --compact', async () => {
    const log = mockApi();
    await runCli(['now', 'Istanbul', '--format', '1'], { hooks });
    await runCli(['now', 'Istanbul', '--compact'], { hooks });
    expect(log.air).toHaveLength(0);
    const waybar = await runCli(['now', 'Istanbul', '--waybar'], { hooks });
    expect(log.air).toHaveLength(1);
    expect(
      (JSON.parse(waybar.stdout) as { tooltip: string }).tooltip
    ).toContain('Air quality moderate');
  });
});
