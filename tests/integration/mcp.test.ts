import { delay, http as mock } from 'msw';
import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import {
  LATEST_PROTOCOL_VERSION,
  PROTOCOL_VERSIONS,
} from '../../src/cli/mcp/protocol.ts';
import { FORECAST_URL } from '../../src/providers/open-meteo/index.ts';
import { VERSION } from '../../src/version.ts';
import { mockApi } from '../helpers/api.ts';
import { runCli, tempHome } from '../helpers/cli.ts';
import { server } from '../helpers/msw.ts';

type Message = Record<string, unknown>;

interface ToolResult {
  content: { type: string; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

const request = (id: number, method: string, params?: unknown) =>
  JSON.stringify({ jsonrpc: '2.0', id, method, params });

const initialize = (version: string = LATEST_PROTOCOL_VERSION) =>
  request(0, 'initialize', {
    protocolVersion: version,
    capabilities: {},
    clientInfo: { name: 'test', version: '1' },
  });

const call = (id: number, name: string, args: unknown = {}) =>
  request(id, 'tools/call', { name, arguments: args });

/**
 * Runs `skycast mcp` with these lines on stdin (a function may wait between
 * them) and returns every message it wrote, by id.
 */
async function mcp(
  lines: (string | (() => Promise<void>))[],
  options: { home?: string } = {}
) {
  const input = Readable.from(
    (async function* () {
      for (const line of lines) {
        if (typeof line === 'function') await line();
        else yield `${line}\n`;
      }
    })()
  );
  const { code, stdout, stderr } = await runCli(['mcp'], {
    stdin: input,
    ...(options.home && { home: options.home }),
  });
  const messages = stdout
    .split('\n')
    .filter(Boolean)
    .map(line => JSON.parse(line) as Message | Message[]);
  const byId = new Map<unknown, Message>();
  for (const message of messages.flat()) byId.set(message.id, message);
  return {
    code,
    stderr,
    messages,
    byId,
    result: (id: number) => byId.get(id)?.result as ToolResult,
  };
}

describe('skycast mcp', () => {
  it('introduces itself in the client’s protocol version, or its newest', async () => {
    for (const version of PROTOCOL_VERSIONS) {
      const { byId } = await mcp([initialize(version)]);
      expect(byId.get(0)?.result).toMatchObject({ protocolVersion: version });
    }
    const { code, byId } = await mcp([initialize('1999-01-01')]);
    expect(code).toBe(0);
    expect(byId.get(0)?.result).toEqual({
      protocolVersion: LATEST_PROTOCOL_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'skycast', title: 'skycast', version: VERSION },
      instructions: expect.stringContaining('Open-Meteo') as unknown,
    });
  });

  it('lists six read-only tools with JSON Schemas for their input', async () => {
    const { byId } = await mcp([
      initialize(),
      '{"jsonrpc":"2.0","method":"notifications/initialized"}',
      request(1, 'tools/list'),
    ]);
    const { tools } = byId.get(1)?.result as {
      tools: {
        name: string;
        inputSchema: Record<string, unknown>;
        annotations: Record<string, unknown>;
      }[];
    };
    expect(tools.map(tool => tool.name)).toEqual([
      'get_current_weather',
      'get_forecast',
      'get_hourly_forecast',
      'compare_weather',
      'get_air_quality',
      'search_places',
    ]);
    for (const tool of tools) {
      expect(tool.inputSchema.type).toBe('object');
      expect(tool.inputSchema).not.toHaveProperty('$schema');
      expect(tool.annotations).toMatchObject({ readOnlyHint: true });
    }
    expect(tools[1]?.inputSchema).toMatchObject({
      properties: {
        days: { type: 'integer', minimum: 1, maximum: 16, default: 7 },
        units: { enum: ['metric', 'imperial'] },
      },
    });
    expect(tools[3]?.inputSchema).toMatchObject({ required: ['places'] });
  });

  it('answers with a summary, the --json payload and structured content', async () => {
    mockApi();
    const { result, stderr } = await mcp([
      initialize(),
      call(1, 'get_current_weather', { place: 'Istanbul' }),
    ]);
    const { content, structuredContent, isError } = result(1);
    expect(isError).toBeUndefined();
    expect(content[0]?.text).toBe(
      'Istanbul, TR  19°C  Overcast  ↙ 18 km/h NE  78%'
    );
    expect(JSON.parse(content[1]?.text ?? '')).toEqual(structuredContent);
    expect(structuredContent).toMatchObject({
      schemaVersion: 1,
      location: { name: 'Istanbul', countryCode: 'TR' },
      current: { temperature: 19.4, condition: 'cloudy' },
      air: { current: { europeanAqi: { value: 52 } } },
    });
    expect(stderr).toBe('');
  });

  it('gives older clients text only', async () => {
    mockApi();
    const { result } = await mcp([
      initialize('2025-03-26'),
      call(1, 'get_forecast', {
        place: 'Istanbul',
        days: 2,
        units: 'imperial',
      }),
    ]);
    const { content, structuredContent } = result(1);
    expect(structuredContent).toBeUndefined();
    const payload = JSON.parse(content[1]?.text ?? '') as {
      daily: unknown[];
      units: { system: string };
    };
    expect(payload.daily).toHaveLength(2);
    expect(payload.units.system).toBe('imperial');
  });

  it('runs every tool', async () => {
    const log = mockApi();
    const { result } = await mcp([
      initialize(),
      call(1, 'get_hourly_forecast', {
        latitude: 41.01,
        longitude: 28.95,
        hours: 6,
      }),
      call(2, 'compare_weather', { places: ['Istanbul', 'Paris', 'Atlantis'] }),
      call(3, 'get_air_quality', { place: 'Istanbul', lang: 'tr' }),
      call(4, 'search_places', { query: 'Paris' }),
    ]);
    expect(result(1).structuredContent).toMatchObject({
      location: { name: null },
    });
    expect(
      (result(1).structuredContent?.hourly as unknown[]).length
    ).toBeLessThanOrEqual(6);
    const compare = result(2).structuredContent as {
      results: { query: string; ok: boolean }[];
    };
    expect(compare.results.map(r => [r.query, r.ok])).toEqual([
      ['Istanbul', true],
      ['Paris', true],
      ['Atlantis', false],
    ]);
    expect(result(2).content[0]?.text).toContain('Atlantis: No place called');
    expect(result(3).content[0]?.text).toContain('Hava kalitesi orta');
    const search = result(4).structuredContent as {
      ambiguous: boolean;
      places: { name: string; countryCode: string }[];
    };
    expect(search.ambiguous).toBe(true);
    expect(search.places[0]).toMatchObject({
      name: 'Paris',
      countryCode: 'FR',
    });
    expect(search.places.length).toBeGreaterThan(1);
    expect(result(4).content[0]?.text.split('\n')[0]).toContain('Paris');
    expect(log.forecast.length).toBe(2);
  });

  it('uses the saved default place when a call names none', async () => {
    mockApi();
    const home = tempHome();
    await runCli(['config', 'set', 'city', 'Istanbul'], { home });
    const { result } = await mcp(
      [initialize(), call(1, 'get_current_weather')],
      { home }
    );
    expect(result(1).structuredContent).toMatchObject({
      location: { name: 'Istanbul' },
    });
  });

  it('reports bad arguments and failures as tool errors the model can read', async () => {
    mockApi();
    const { result } = await mcp([
      initialize(),
      call(1, 'get_forecast', { place: 'Istanbul', days: 99 }),
      call(2, 'get_current_weather', { place: 'Atlantis' }),
      call(3, 'get_current_weather', { place: 'Istanbul', country: 'XX' }),
      call(4, 'get_current_weather', { latitude: 41 }),
      call(5, 'get_current_weather', { place: 'Atlantis', lang: 'tr' }),
    ]);
    expect(result(1)).toMatchObject({ isError: true });
    expect(result(1).content[0]?.text).toContain('days');
    expect(result(2).content[0]?.text).toContain('No place called “Atlantis”');
    expect(result(3).content[0]?.text).toContain('“XX” is not a two-letter');
    expect(result(4).content[0]?.text).toBe('--lat and --lon go together.');
    expect(result(5).content[0]?.text).toContain('“Atlantis”');
    expect(result(5).content[0]?.text).not.toContain('No place');
  });

  it('keeps to JSON-RPC: errors, notifications, batches', async () => {
    const { messages, byId } = await mcp([
      'not json',
      '[]',
      '{"jsonrpc":"1.0","id":7,"method":"ping"}',
      '{"jsonrpc":"2.0","id":8,"method":"ping","params":[1]}',
      '{"jsonrpc":"2.0","id":9,"result":{}}',
      '{"jsonrpc":"2.0","method":"notifications/whatever"}',
      request(10, 'resources/list'),
      call(11, 'get_snow_forecast'),
      `[${request(12, 'ping')},${request(13, 'ping')}]`,
    ]);
    expect(messages[0]).toEqual({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32_700, message: 'Parse error' },
    });
    expect(messages[1]).toMatchObject({ id: null, error: { code: -32_600 } });
    expect(byId.get(7)).toMatchObject({ error: { code: -32_600 } });
    expect(byId.get(8)).toMatchObject({ error: { code: -32_602 } });
    expect(byId.get(10)).toMatchObject({ error: { code: -32_601 } });
    expect(byId.get(11)).toMatchObject({
      error: { code: -32_602, message: 'Unknown tool: get_snow_forecast' },
    });
    expect(messages.at(-1)).toEqual([
      { jsonrpc: '2.0', id: 12, result: {} },
      { jsonrpc: '2.0', id: 13, result: {} },
    ]);
    // Nine lines in, seven answers out: none for the response or notification.
    expect(messages).toHaveLength(7);
  });

  it('stops a cancelled call without answering it', async () => {
    mockApi();
    server.use(mock.get(FORECAST_URL, () => delay('infinite')));
    const { messages, byId } = await mcp([
      initialize(),
      call(1, 'get_forecast', { latitude: 41, longitude: 29 }),
      () => new Promise(resolve => setTimeout(resolve, 50)),
      JSON.stringify({
        jsonrpc: '2.0',
        method: 'notifications/cancelled',
        params: { requestId: 1, reason: 'test' },
      }),
      request(2, 'ping'),
    ]);
    expect(byId.has(1)).toBe(false);
    expect(byId.get(2)).toMatchObject({ result: {} });
    expect(messages).toHaveLength(2);
  });

  it('reads arguments that are missing or odd as a tool error', async () => {
    const { result, messages } = await mcp([
      request(1, 'tools/call', { name: 'search_places' }),
      call(2, 'search_places', 'Paris'),
      '{"jsonrpc":"2.0","method":"notifications/cancelled","params":{"requestId":{}}}',
    ]);
    expect(result(1)).toMatchObject({ isError: true });
    expect(result(1).content[0]?.text).toContain('query');
    expect(result(2)).toMatchObject({ isError: true });
    expect(messages).toHaveLength(2);
  });

  it('stops reading on Ctrl+C and exits cleanly', async () => {
    mockApi();
    server.use(mock.get(FORECAST_URL, () => delay('infinite')));
    const controller = new AbortController();
    // Stays open, like a client that never closes stdin.
    const input = Readable.from(
      (async function* () {
        yield `${request(1, 'ping')}\n`;
        yield `${call(2, 'get_forecast', { latitude: 41, longitude: 29 })}\n`;
        setTimeout(() => {
          controller.abort();
        }, 30);
        await new Promise(() => undefined);
      })()
    );
    const { code, stdout, stderr } = await runCli(['mcp'], {
      stdin: input,
      signal: controller.signal,
    });
    expect(code).toBe(0);
    // The ping is answered; the call cut short is not.
    expect(JSON.parse(stdout)).toEqual({ jsonrpc: '2.0', id: 1, result: {} });
    expect(stderr).toBe('');
  });

  it('says so when stdin can’t be read', async () => {
    const { code, stdout, stderr } = await runCli(['mcp']);
    expect(code).toBe(1);
    expect(stdout).toBe('');
    expect(stderr).toBe('skycast mcp: stdin can’t be read\n');
  });
});
