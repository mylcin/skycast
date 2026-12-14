import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import pkg from '../../package.json' with { type: 'json' };

const server = JSON.parse(
  readFileSync(new URL('../../server.json', import.meta.url), 'utf8')
) as {
  name: string;
  description: string;
  version: string;
  packages: {
    identifier: string;
    version: string;
    packageArguments: { value: string }[];
  }[];
};

describe('server.json, the MCP Registry entry', () => {
  it('names this package, in this version, run as `skycast mcp`', () => {
    // The registry checks ownership through mcpName in package.json.
    expect(server.name).toBe(pkg.mcpName);
    expect(server.version).toBe(pkg.version);
    expect(server.packages).toEqual([
      expect.objectContaining({
        identifier: pkg.name,
        version: pkg.version,
        packageArguments: [{ type: 'positional', value: 'mcp' }],
      }),
    ]);
    expect(server.description.length).toBeLessThanOrEqual(100);
  });
});
