import {
  CommanderError,
  type CommandUnknownOpts,
} from '@commander-js/extra-typings';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  ConfigError,
  ExitCode,
  LocationNotFoundError,
  UsageError,
} from '../core/errors.ts';
import type { WeatherReport } from '../core/models.ts';
import { getMessages, type Messages } from '../i18n/index.ts';
import {
  createConfigStore,
  EMPTY_CONFIG,
  type Config,
} from '../infra/config-store.ts';
import { createFileCache } from '../infra/file-cache.ts';
import { resolvePaths } from '../infra/paths.ts';
import { type JsonObject, renderJson } from '../renderers/json.ts';
import { createPaint } from '../renderers/paint.ts';
import * as airCommand from './commands/air.ts';
import { info as cacheInfo } from './commands/cache.ts';
import * as configCommands from './commands/config.ts';
import * as favorites from './commands/favorites.ts';
import { home } from './commands/home.ts';
import * as weather from './commands/weather.ts';
import { editDistance } from '../utils/edit-distance.ts';
import { completionScript } from './completion.ts';
import { describeError, translateCommanderError } from './errors.ts';
import { REFRESH_ENV, type Hooks, type Io } from './io.ts';
import { placeFromTimeZone, type Fallback } from './locate.ts';
import { buildProgram, type Actions } from './program.ts';
import { isNewWeather } from './seen.ts';
import { createSession, type GlobalOptions, type Session } from './session.ts';
import {
  type Animation,
  optionArgs,
  resolveAnimation,
  resolveLang,
  resolvePicture,
  scanLang,
  systemTimeZone,
} from './settings.ts';
import { canAnimate, colorLevel } from './terminal.ts';

export type { Hooks, Io } from './io.ts';

/** The global options of a command, after commander has validated them. */
function globalsOf(command: CommandUnknownOpts): GlobalOptions {
  const options = command.optsWithGlobals() as Record<string, unknown>;
  return {
    units:
      options.units === 'imperial' || options.units === 'metric'
        ? options.units
        : undefined,
    lang:
      options.lang === 'en' || options.lang === 'tr' ? options.lang : undefined,
    json: options.json === true ? true : undefined,
    color: options.color !== false,
    compact: options.compact === true ? true : undefined,
    verbose: options.verbose === true ? true : undefined,
    ascii: options.ascii === true ? true : undefined,
    cache: options.cache !== false,
  };
}

/**
 * `skycast Istanbul` is short for `skycast now Istanbul`, so a mistyped
 * command would be looked up as a place. Catch the obvious typos first.
 */
function checkTypo(
  words: readonly string[],
  program: CommandUnknownOpts,
  t: Messages
): void {
  const [word] = words;
  if (words.length !== 1 || !word || word.length < 3) return;
  const lower = word.toLowerCase();
  const allowed = lower.length <= 5 ? 1 : 2;
  for (const command of program.commands) {
    for (const name of [command.name(), ...command.aliases()]) {
      if (editDistance(lower, name) <= allowed) {
        throw new UsageError(t.cli.didYouMean(name));
      }
    }
  }
}

/**
 * `skycast Istanbul --animate` is short for `skycast now Istanbul
 * --animate`: the arguments go to now when the first word isn't a command,
 * or when there is no word but now's own options are given. A bare
 * `skycast`, with global options at most, stays home.
 */
export function shortForNow(
  argv: readonly string[],
  program: CommandUnknownOpts
): boolean {
  const now = program.commands.find(command => command.name() === 'now');
  if (!now) return false;
  const commands = new Set(
    program.commands.flatMap(command => [command.name(), ...command.aliases()])
  );
  commands.add('help');
  const flags = (options: typeof now.options): string[] =>
    options
      .flatMap(option => [option.long, option.short])
      .filter(f => f !== undefined);
  const valued = new Set(
    flags(
      [...program.options, ...now.options].filter(o => o.required || o.optional)
    )
  );
  const own = new Set(flags(now.options));
  let nowOnly = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    if (arg === '--') return i + 1 < argv.length || nowOnly;
    if (!arg.startsWith('-') || arg === '-') return !commands.has(arg);
    const [flag = arg] = arg.split('=');
    if (own.has(flag)) nowOnly = true;
    // -l tr, or bundled short flags ending in one that takes a value.
    const short = !arg.startsWith('--') ? `-${arg.slice(-1)}` : flag;
    if (!arg.includes('=') && valued.has(short)) i++;
  }
  return nowOnly;
}

/**
 * Runs the CLI with the given arguments and resolves to the exit code. It
 * never calls process.exit, so output is flushed and tests can call it.
 */
export async function run(
  argv: readonly string[],
  io: Io,
  hooks: Hooks = {}
): Promise<number> {
  const options = optionArgs(argv);
  const early = {
    json: options.includes('--json'),
    color: !options.includes('--no-color'),
    verbose: options.includes('--verbose'),
  };
  const errPaint = createPaint(colorLevel(io.stderr, io.env, early.color));
  const paths = resolvePaths(io.env, io.platform, hooks.homedir ?? homedir());
  const store = createConfigStore(join(paths.config, 'config.json'));
  const fileCache = createFileCache(join(paths.cache, 'http'), hooks.now);
  // What `now` last showed for each place, so it animates only what's new.
  const seenCache = createFileCache(join(paths.cache, 'seen'), hooks.now);

  // A broken settings file must not stop `config reset`, help or completion,
  // so the error is kept and raised only by commands that read settings.
  let config: Config = EMPTY_CONFIG;
  let configError: ConfigError | undefined;
  try {
    config = await store.load();
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    configError = error;
  }
  const settings = (): Config => {
    if (configError) throw configError;
    return config;
  };

  let t = getMessages(
    resolveLang({ flag: scanLang(argv), env: io.env, saved: config.lang })
  );
  let exitCode: number = ExitCode.ok;

  /**
   * Status bars poll and can't wait, so --format and --waybar answer from an expired
   * cache entry at once and a detached copy of the command refreshes it.
   * One copy per run, and one per entry every two minutes (see claim). The
   * copy itself fetches: it runs with REFRESH_ENV set.
   */
  let refreshing = false;
  const { refresh } = io;
  const refreshLater =
    refresh && io.env[REFRESH_ENV] === undefined
      ? async (key: string): Promise<void> => {
          if (refreshing || !(await fileCache.claim(key))) return;
          refreshing = true;
          refresh();
        }
      : undefined;

  const session = (
    command: CommandUnknownOpts,
    saved: Config = settings(),
    { cacheFirst = false } = {}
  ): Session => {
    const created = createSession({
      io,
      hooks,
      options: globalsOf(command),
      saved: { units: saved.units, lang: saved.lang, theme: saved.theme },
      cache: fileCache,
      ...(cacheFirst && refreshLater && { onExpired: refreshLater }),
    });
    t = created.t;
    return created;
  };
  const defaultCity = () => config.city;
  /**
   * The saved place or, in output people read, the place the time zone is
   * named after (see placeFromTimeZone). JSON, status lines and MCP never
   * guess: a program gets the error and says which place it means.
   */
  const placeFor =
    (current: Session, guess = !current.json): Fallback =>
    async () =>
      config.city ??
      (guess
        ? await placeFromTimeZone(current, systemTimeZone(io.env))
        : undefined);
  /**
   * How the full `now` view animates, where it can: on a terminal that
   * shows frames, and not with --json or --compact.
   */
  const animation = (
    current: Session,
    saved: Config,
    flag?: boolean
  ): Animation | undefined =>
    !current.json && !current.compact && canAnimate(io)
      ? resolveAnimation({ flag, env: io.env, saved: saved.animation })
      : undefined;
  /** Whether the full view draws its picture. */
  const withPicture = (saved: Config, flag?: boolean): boolean =>
    resolvePicture({ flag, env: io.env, saved: saved.picture }) === 'on';
  /** Whether the weather is new to the user; see seen.ts. */
  const isNew =
    (current: Session) =>
    (report: WeatherReport): Promise<boolean> =>
      isNewWeather(seenCache, report, current.now());
  /**
   * Settings commands work from whatever still validates, so a bad value
   * can be fixed with `config set` instead of only by editing the file.
   */
  const configCommand = async (command: CommandUnknownOpts) => {
    const { config: salvaged } = await store.salvage();
    return {
      session: session(command, salvaged),
      store,
      config: salvaged,
      env: io.env,
    };
  };
  const print = (
    command: CommandUnknownOpts,
    json: JsonObject,
    text: string
  ): void => {
    io.stdout.write(globalsOf(command).json ? renderJson(json) : `${text}\n`);
  };

  // Set when the arguments were short for now: see shortForNow.
  let bare = false;
  const actions: Actions = {
    async home(_words, command) {
      const current = session(command);
      const saved = settings();
      const picture = withPicture(saved);
      if (await home(current, saved, { picture })) return;
      if (current.json) {
        io.stdout.write(renderJson({ city: null, favorites: [] }));
        return;
      }
      // Nothing saved: the time zone's place, else how to set one up.
      const guessed = await placeFromTimeZone(current, systemTimeZone(io.env));
      if (guessed) {
        await weather.now(
          current,
          {
            words: [],
            animate: animation(current, saved),
            isNew: isNew(current),
            picture,
          },
          () => guessed
        );
        return;
      }
      io.stdout.write(`${t.cli.home.empty}\n\n`);
      command.outputHelp();
    },
    async now(words, flags, command) {
      const saved = settings();
      const statusLine = flags.format !== undefined || flags.waybar === true;
      const current = session(command, saved, { cacheFirst: statusLine });
      try {
        await weather.now(
          current,
          {
            words,
            ...flags,
            animate: statusLine
              ? undefined
              : animation(current, saved, flags.animate),
            isNew: isNew(current),
            picture: withPicture(saved, flags.picture),
          },
          placeFor(current, !statusLine && !current.json)
        );
      } catch (error) {
        // Only a bare word that isn't a place can be a mistyped command.
        if (bare && error instanceof LocationNotFoundError)
          checkTypo(words, command.parent ?? command, t);
        throw error;
      }
    },
    async live(words, flags, command) {
      const { live } = await import('./commands/live.ts');
      const current = session(command);
      await live(current, { words, ...flags }, placeFor(current));
    },
    forecast(words, flags, command) {
      const current = session(command);
      return weather.forecast(current, { words, ...flags }, placeFor(current));
    },
    hourly(words, flags, command) {
      const current = session(command);
      return weather.hourly(current, { words, ...flags }, placeFor(current));
    },
    air(words, flags, command) {
      const current = session(command);
      return airCommand.air(current, { words, ...flags }, placeFor(current));
    },
    async mcp(command) {
      const { serve } = await import('./mcp/server.ts');
      const globals = globalsOf(command);
      const saved = settings();
      exitCode = await serve({
        io,
        lang: resolveLang({
          flag: globals.lang,
          env: io.env,
          saved: saved.lang,
        }),
        context: {
          session: ({ units, lang, signal }) =>
            createSession({
              // No prompts (JSON sessions never ask) and no spinner: stdin
              // carries the protocol.
              io: { ...io, stdin: { isTTY: false }, signal },
              hooks,
              options: {
                ...globals,
                units: units ?? globals.units,
                lang: lang ?? globals.lang,
                json: true,
              },
              saved: { units: saved.units, lang: saved.lang },
              cache: fileCache,
            }),
          defaultCity,
        },
      });
    },
    async compare(places, command) {
      exitCode = await weather.compare(session(command), places);
    },
    completion(shell, command) {
      io.stdout.write(completionScript(shell, command.parent ?? command));
    },
    config: {
      async list(command) {
        configCommands.list(await configCommand(command));
      },
      async get(key, command) {
        configCommands.get(await configCommand(command), key);
      },
      async set(key, value, flags, command) {
        await configCommands.set(
          await configCommand(command),
          key,
          value,
          flags.country
        );
      },
      async unset(key, command) {
        await configCommands.unset(await configCommand(command), key);
      },
      async reset(command) {
        // Works on a broken file too: that is what it is for.
        const result = await store.reset();
        print(
          command,
          { reset: true, ...result },
          result.backup
            ? t.cli.config.resetBackup(result.backup)
            : t.cli.config.reset(result.favorites)
        );
      },
      path(command) {
        print(command, { path: store.path }, store.path);
      },
    },
    favorites: {
      async add(words, flags, command) {
        await favorites.add(await configCommand(command), words, flags.country);
      },
      async remove(ref, command) {
        await favorites.remove(await configCommand(command), ref);
      },
      async list(command) {
        favorites.list({ ...(await configCommand(command)) });
      },
    },
    cache: {
      async info(command) {
        // Like the settings commands, it works with a broken settings file.
        const { config: salvaged } = await store.salvage();
        await cacheInfo(session(command, salvaged), fileCache);
      },
      async clear(command) {
        // What `now` last showed goes too: it says which places you looked at.
        const [count] = await Promise.all([
          fileCache.clear(),
          seenCache.clear(),
        ]);
        print(command, { cleared: count }, t.cli.cacheCleared(count));
      },
      path(command) {
        print(command, { path: fileCache.directory }, fileCache.directory);
      },
    },
  };

  // Set from callbacks, so an object: TypeScript would narrow a plain `let`.
  const errors = { reported: false };
  const report = (code: string, message: string, exit: number): void => {
    errors.reported = true;
    if (early.json) {
      io.stderr.write(
        `${JSON.stringify({ error: { code, message, exitCode: exit } })}\n`
      );
    } else {
      io.stderr.write(`${errPaint.error('skycast:')} ${message}\n`);
    }
  };

  const program = buildProgram({
    t,
    actions,
    output: {
      writeOut: text => io.stdout.write(text),
      // In JSON mode stderr carries one JSON error line, so help printed
      // as an error (`skycast cache`) is left out.
      writeErr: text => {
        if (!early.json) io.stderr.write(text);
      },
      outputError: text => {
        report('USAGE', translateCommanderError(text, t), ExitCode.usage);
      },
    },
  });

  try {
    bare = shortForNow(argv, program);
    await program.parseAsync(bare ? ['now', ...argv] : [...argv], {
      from: 'user',
    });
    return exitCode;
  } catch (error) {
    if (error instanceof CommanderError) {
      // Help and --version "fail" with exit code 0.
      if (error.exitCode === 0) return ExitCode.ok;
      // A parent command without its subcommand shows help as an error.
      if (!errors.reported && early.json) {
        report(
          'USAGE',
          t.cli.errors.missingArgument(
            t.cli.argumentNames.command ?? 'command'
          ),
          ExitCode.usage
        );
      }
      return ExitCode.usage;
    }
    const failure = describeError(error, t);
    if (failure.message)
      report(failure.code, failure.message, failure.exitCode);
    if (failure.unexpected && !early.json) {
      io.stderr.write(`${errPaint.dim(t.cli.errors.verboseHint)}\n`);
      if (early.verbose && error instanceof Error && error.stack) {
        io.stderr.write(`${errPaint.dim(error.stack)}\n`);
      }
    }
    return failure.exitCode;
  }
}
