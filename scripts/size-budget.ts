/**
 * Fails when the bundle outgrows its budget. Run after `npm run build`:
 *   node scripts/size-budget.ts
 *
 * The entry chunk is parsed on every run, including each status-bar refresh,
 * so it has the tightest budget. Commands that only some people use (the
 * place picker, the spinner, `live`, `mcp`) load as separate chunks and only
 * count towards the total.
 */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const KB = 1000;
const BUDGET = {
  /** dist/cli.mjs */
  entry: 270 * KB,
  /** Every .mjs file in dist. */
  total: 420 * KB,
};

const dir = join(import.meta.dirname, '..', 'dist');
const chunks = readdirSync(dir)
  .filter(name => name.endsWith('.mjs'))
  .map(name => ({ name, size: statSync(join(dir, name)).size }))
  .sort((a, b) => b.size - a.size);

const entry = chunks.find(chunk => chunk.name === 'cli.mjs')?.size ?? 0;
const total = chunks.reduce((sum, chunk) => sum + chunk.size, 0);
const kb = (bytes: number) => `${(bytes / KB).toFixed(1)} kB`;

for (const chunk of chunks) {
  process.stdout.write(`${kb(chunk.size).padStart(10)}  ${chunk.name}\n`);
}

const failures = [
  entry === 0 && 'dist/cli.mjs is missing: run `npm run build` first.',
  entry > BUDGET.entry &&
    `dist/cli.mjs is ${kb(entry)}, over its ${kb(BUDGET.entry)} budget.`,
  total > BUDGET.total &&
    `The chunks add up to ${kb(total)}, over the ${kb(BUDGET.total)} budget.`,
].filter(message => typeof message === 'string');

if (failures.length > 0) {
  process.stderr.write(
    `\n${failures.join('\n')}\nMove rarely used code behind import(), or raise the budget in scripts/size-budget.ts with a reason.\n`
  );
  process.exitCode = 1;
} else {
  process.stdout.write(
    `\nentry ${kb(entry)} of ${kb(BUDGET.entry)}, total ${kb(total)} of ${kb(BUDGET.total)}\n`
  );
}
