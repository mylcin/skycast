import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  startFixtureServer,
  type FixtureServer,
} from '../../scripts/fixture-server.ts';
import pkg from '../../package.json' with { type: 'json' };

/**
 * The official MCP client against the built CLI: if the SDK accepts every
 * answer (it validates them with its own schemas), so will the assistants
 * built on it. `npm run build` first.
 */
const CLI = fileURLToPath(new URL('../../dist/cli.mjs', import.meta.url));

let server: FixtureServer | undefined;
let client: Client | undefined;
let transport: StdioClientTransport | undefined;

beforeAll(async () => {
  if (!existsSync(CLI))
    throw new Error('dist/cli.mjs is missing: run `npm run build` first.');
  server = await startFixtureServer();
  const home = mkdtempSync(join(tmpdir(), 'skycast-mcp-'));
  transport = new StdioClientTransport({
    command: process.execPath,
    args: [CLI, 'mcp'],
    env: {
      PATH: process.env.PATH ?? '',
      LANG: 'en_US.UTF-8',
      TZ: 'Europe/Istanbul',
      SKYCAST_FORECAST_URL: server.forecastUrl,
      SKYCAST_GEOCODING_URL: server.geocodingUrl,
      SKYCAST_AIR_QUALITY_URL: server.airQualityUrl,
      SKYCAST_CONFIG_DIR: join(home, 'config'),
      SKYCAST_CACHE_DIR: join(home, 'cache'),
    },
    stderr: 'pipe',
  });
  client = new Client({ name: 'skycast-e2e', version: '1.0.0' });
  await client.connect(transport);
});

afterAll(async () => {
  await client?.close();
  await server?.close();
});

function connected(): Client {
  if (!client) throw new Error('not connected');
  return client;
}

interface Text {
  type: string;
  text: string;
}

describe('skycast mcp with the official SDK client', () => {
  it('introduces itself', () => {
    expect(connected().getServerVersion()).toMatchObject({
      name: 'skycast',
      version: pkg.version,
    });
    expect(connected().getServerCapabilities()).toMatchObject({ tools: {} });
    expect(connected().getInstructions()).toContain('Open-Meteo');
  });

  it('lists the tools', async () => {
    const { tools } = await connected().listTools();
    expect(tools.map(tool => tool.name)).toContain('get_current_weather');
    expect(tools).toHaveLength(6);
  });

  it('calls a tool and gets structured content', async () => {
    const result = await connected().callTool({
      name: 'get_current_weather',
      arguments: { place: 'Istanbul' },
    });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toMatchObject({
      schemaVersion: 1,
      location: { name: 'Istanbul' },
    });
    const [summary] = result.content as Text[];
    expect(summary?.text).toMatch(/^Istanbul, TR {2}19°C {2}Overcast/);
  });

  it('runs the other tools', async () => {
    for (const [name, args] of [
      ['get_forecast', { place: 'Istanbul', days: 3 }],
      ['get_hourly_forecast', { latitude: 41.01, longitude: 28.95, hours: 6 }],
      ['compare_weather', { places: ['Istanbul', 'Paris'] }],
      ['get_air_quality', { place: 'Istanbul' }],
      ['search_places', { query: 'Paris' }],
    ] as const) {
      const result = await connected().callTool({ name, arguments: args });
      expect(result.isError, name).toBeFalsy();
      expect(result.structuredContent, name).toMatchObject({
        schemaVersion: 1,
      });
    }
  });

  it('returns a tool error for a place it can’t find', async () => {
    const result = await connected().callTool({
      name: 'get_current_weather',
      arguments: { place: 'Atlantis' },
    });
    expect(result.isError).toBe(true);
    expect((result.content as Text[])[0]?.text).toContain('Atlantis');
  });

  it('answers ping', async () => {
    await expect(connected().ping()).resolves.toEqual({});
  });
});
