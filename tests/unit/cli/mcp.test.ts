import { describe, expect, it } from 'vitest';
import * as z from 'zod';
import {
  classify,
  lineSplitter,
  negotiate,
  PROTOCOL_VERSIONS,
} from '../../../src/cli/mcp/protocol.ts';
import { describeTool, TOOLS } from '../../../src/cli/mcp/tools.ts';

describe('MCP tools', () => {
  it.each(TOOLS.map(tool => [tool.name, tool] as const))(
    '%s: the written-out JSON Schema matches the zod one',
    (_name, tool) => {
      const { $schema: dialect, ...generated } = z.toJSONSchema(tool.input, {
        io: 'input',
      });
      expect(dialect).toBe('https://json-schema.org/draft/2020-12/schema');
      expect(tool.inputSchema).toEqual(generated);
      expect(describeTool(tool).inputSchema).toBe(tool.inputSchema);
    }
  );

  it('has unique names in the shape MCP allows', () => {
    const names = TOOLS.map(tool => tool.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[a-z_]{1,64}$/);
  });
});

describe('MCP protocol', () => {
  it('negotiates the version', () => {
    expect(negotiate('2025-06-18')).toBe('2025-06-18');
    expect(negotiate('2030-01-01')).toBe(PROTOCOL_VERSIONS[0]);
    expect(negotiate(42)).toBe(PROTOCOL_VERSIONS[0]);
  });

  it('sorts messages', () => {
    expect(classify({ jsonrpc: '2.0', id: 1, method: 'ping' })).toEqual({
      kind: 'request',
      request: { id: 1, method: 'ping' },
    });
    expect(classify({ jsonrpc: '2.0', method: 'x', params: { a: 1 } })).toEqual(
      { kind: 'notification', notification: { method: 'x', params: { a: 1 } } }
    );
    expect(classify({ jsonrpc: '2.0', id: 1, error: {} })).toEqual({
      kind: 'response',
    });
    for (const bad of [
      null,
      [],
      'ping',
      { jsonrpc: '2.0', id: 1 },
      { jsonrpc: '2.0', id: {}, method: 'ping' },
      { jsonrpc: '2.0', id: Number.NaN, method: 'ping' },
    ])
      expect(classify(bad).kind).toBe('invalid');
    expect(classify({ jsonrpc: '2.0', id: 'a', method: 1 })).toMatchObject({
      error: { id: 'a', error: { code: -32_600 } },
    });
  });

  it('splits lines across chunks, with or without CR', () => {
    const split = lineSplitter();
    expect(split('{"a":')).toEqual([]);
    expect(split('1}\r\n\n{"b"')).toEqual(['{"a":1}']);
    expect(split(':2}\n')).toEqual(['{"b":2}']);
  });
});
