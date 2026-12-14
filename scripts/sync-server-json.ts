/**
 * Writes package.json's version into server.json, the MCP Registry entry,
 * so both name the release being published. Runs in `npm run
 * version-packages`, after `changeset version` bumps package.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
  version: string;
};
const server = JSON.parse(readFileSync('server.json', 'utf8')) as {
  version: string;
  packages: { version: string }[];
};
server.version = pkg.version;
for (const entry of server.packages) entry.version = pkg.version;
writeFileSync('server.json', `${JSON.stringify(server, null, 2)}\n`);
