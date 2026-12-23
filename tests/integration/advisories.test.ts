import { describe, expect, it } from 'vitest';
import { CLIMATES_AT, mockApi } from '../helpers/api.ts';
import { runCli, tempHome } from '../helpers/cli.ts';

const hooks = { now: () => CLIMATES_AT };

/** `now`, in text and in JSON, for a place whose climate is extreme. */
async function now(place: string) {
  const { stdout } = await runCli(['now', place], { hooks });
  const json = await runCli(['now', place, '--json'], { hooks });
  const { advisories } = JSON.parse(json.stdout) as {
    advisories: { kind: string; repeated: boolean }[];
  };
  return { stdout, advisories };
}

describe('advisories where the weather is always extreme', () => {
  it('doesn’t warn Yakutsk of frost every winter day', async () => {
    mockApi();
    const { stdout, advisories } = await now('Yakutsk');
    expect(stdout).toContain('-49°');
    expect(stdout).not.toContain('frost');
    expect(advisories).toMatchObject([
      { kind: 'frost', repeated: true },
      { kind: 'frost', repeated: true },
    ]);
  });

  it('nor Marble Bar of heat every summer day', async () => {
    mockApi();
    const { stdout, advisories } = await now('Marble Bar');
    expect(stdout).toContain('39°');
    expect(stdout).not.toContain('extremely hot');
    expect(advisories).toMatchObject([
      { kind: 'heat', repeated: true },
      { kind: 'heat', repeated: true },
    ]);
  });

  it('keeps plain skycast as quiet as now', async () => {
    const log = mockApi();
    const home = tempHome();
    await runCli(['config', 'set', 'city', 'Yakutsk'], { home, hooks });
    const { stdout } = await runCli([], { home, hooks });
    expect(stdout).toContain('Yakutsk');
    expect(stdout).not.toContain('frost');
    expect(log.forecast[0]?.get('past_days')).toBe('1');
  });
});
