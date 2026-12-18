import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildProgram, type Actions } from '../../src/cli/program.ts';
import { shortForNow } from '../../src/cli/run.ts';
import { getMessages } from '../../src/i18n/index.ts';
import { VERSION } from '../../src/version.ts';
import { runCli } from '../helpers/cli.ts';

describe('run', () => {
  it('prints the version', async () => {
    const result = await runCli(['--version']);
    expect(result.code).toBe(0);
    expect(result.stdout.trim()).toBe(VERSION);
  });
});

describe('shortForNow', () => {
  const program = buildProgram({
    t: getMessages('en'),
    // Routing reads the command tree; it never runs a command.
    actions: new Proxy({}, { get: () => () => undefined }) as Actions,
    output: {},
  });
  const now = program.commands.find(command => command.name() === 'now');
  if (!now) throw new Error('no now command');
  const commands = new Set([
    'help',
    ...program.commands.flatMap(command => [
      command.name(),
      ...command.aliases(),
    ]),
  ]);

  /** What a user may type after an option that takes a value. */
  const value = fc.string({ minLength: 1 }).filter(v => !v.startsWith('-'));
  /** An option as typed: `--lang tr`, `-l tr`, `--lang=tr` or `--json`. */
  const typed = (options: typeof program.options) =>
    fc.oneof(
      ...options.map(option => {
        const flags = [option.long, option.short].filter(f => f !== undefined);
        if (!option.required && !option.optional) {
          return fc.constantFrom(...flags).map(flag => [flag]);
        }
        return fc.oneof(
          fc.tuple(fc.constantFrom(...flags), value),
          value.map(v => [`${option.long}=${v}`])
        );
      })
    );
  /** Short flags run together, the last one perhaps taking a value: -cl tr. */
  const bundle = fc
    .tuple(
      fc.array(fc.constantFrom('c', 'V'), { minLength: 1, maxLength: 3 }),
      fc.option(fc.tuple(fc.constantFrom('u', 'l'), value))
    )
    .map(([flags, last]) =>
      last ? [`-${flags.join('')}${last[0]}`, last[1]] : [`-${flags.join('')}`]
    );
  const global = fc.oneof(typed(program.options), bundle);
  const own = typed(now.options);
  /** The first word: a command, a place, or `-` (a place, to commander). */
  const word = fc.oneof(fc.constantFrom(...commands), value, fc.constant('-'));

  it('sends a first word that is not a command to now, after any options', () => {
    fc.assert(
      fc.property(
        fc.array(fc.oneof(global, own)),
        word,
        fc.array(fc.string()),
        (options, first, rest) => {
          const argv = [...options.flat(), first, ...rest];
          expect(shortForNow(argv, program)).toBe(!commands.has(first));
        }
      )
    );
  });

  it('with no word, sends now’s own options to now and leaves the rest home', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.oneof(
            global.map(option => ({ option, own: false })),
            own.map(option => ({ option, own: true }))
          )
        ),
        options => {
          const argv = options.flatMap(({ option }) => option);
          expect(shortForNow(argv, program)).toBe(options.some(o => o.own));
        }
      )
    );
  });

  it('takes anything after -- as a place', () => {
    fc.assert(
      fc.property(
        fc.array(global),
        fc.array(fc.string(), { minLength: 1 }),
        (options, words) => {
          expect(
            shortForNow([...options.flat(), '--', ...words], program)
          ).toBe(true);
        }
      )
    );
  });
});
