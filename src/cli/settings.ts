import type { UnitSystem } from '../core/models.ts';
import { unitsForLocale } from '../core/units.ts';
import { isLang, type Lang } from '../i18n/index.ts';
import type { Theme } from '../renderers/paint.ts';
import type { Io } from './io.ts';

/** The user's locale as BCP 47 ("tr-TR"), from the environment or Intl. */
export function systemLocale(env: Io['env']): string | undefined {
  // Empty values count as unset, as in POSIX.
  const raw = env.LC_ALL || env.LC_MESSAGES || env.LANG;
  // POSIX locales look like "tr_TR.UTF-8"; "C" and "POSIX" say nothing.
  const posix = raw?.split('.')[0]?.replace('_', '-');
  if (posix && posix !== 'C' && posix !== 'POSIX') return posix;
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    return undefined;
  }
}

/** The system time zone: TZ, or what Intl reports. */
export function systemTimeZone(env: Io['env']): string | undefined {
  if (env.TZ) return env.TZ.replace(/^:/, '');
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

function langOf(locale: string | undefined): Lang {
  return locale?.toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

/**
 * The value of `--lang` before commander runs: help text is built in the
 * chosen language, so it has to be known first.
 */
export function scanLang(argv: readonly string[]): string | undefined {
  let found: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    if (arg === '--') break;
    if (arg === '--lang') found = argv[i + 1];
    else if (arg.startsWith('--lang=')) found = arg.slice('--lang='.length);
    else if (/^-[a-zA-Z]*l/.test(arg) && !arg.startsWith('--')) {
      // -l tr, -ltr, -cl tr: short flags can be bundled, the value follows l.
      const rest = arg.slice(arg.indexOf('l') + 1);
      found = rest || argv[i + 1];
    }
  }
  return found;
}

/** Arguments before `--`, where options can appear. */
export function optionArgs(argv: readonly string[]): readonly string[] {
  const end = argv.indexOf('--');
  return end === -1 ? argv : argv.slice(0, end);
}

export interface SettingSources<T> {
  readonly flag?: string | undefined;
  readonly env: Io['env'];
  readonly saved?: T | undefined;
}

/** --lang, then SKYCAST_LANG, then the saved setting, then the system. */
export function resolveLang({ flag, env, saved }: SettingSources<Lang>): Lang {
  for (const value of [flag, env.SKYCAST_LANG]) {
    if (value && isLang(value)) return value;
  }
  return saved ?? langOf(systemLocale(env));
}

const isUnits = (value: string): value is UnitSystem =>
  value === 'metric' || value === 'imperial';

/** --units, then SKYCAST_UNITS, then the saved setting, then the locale. */
export function resolveUnits({
  flag,
  env,
  saved,
}: SettingSources<UnitSystem>): UnitSystem {
  for (const value of [flag, env.SKYCAST_UNITS]) {
    if (value && isUnits(value)) return value;
  }
  return saved ?? unitsForLocale(systemLocale(env), systemTimeZone(env));
}

/**
 * When `now` animates its picture: `on` when the weather is new to you (see
 * seen.ts), `always` every time, `off` never. A weather tool runs several
 * times a day, and the prompt waits while the picture plays.
 */
export type Animation = 'on' | 'always' | 'off';

/** 1, on, true, yes; 0, off, false, no. Anything else says nothing. */
function onOff(value: string | undefined): 'on' | 'off' | undefined {
  const word = value?.trim().toLowerCase() ?? '';
  if (['1', 'on', 'true', 'yes'].includes(word)) return 'on';
  if (['0', 'off', 'false', 'no'].includes(word)) return 'off';
  return undefined;
}

/** SKYCAST_ANIMATION: on or off (see onOff), or always. */
export function animationEnv(env: Io['env']): Animation | undefined {
  const value = env.SKYCAST_ANIMATION;
  if (value?.trim().toLowerCase() === 'always') return 'always';
  return onOff(value);
}

/**
 * --animate (every time) or --no-animate, then SKYCAST_ANIMATION, then the
 * setting; on by default.
 */
export function resolveAnimation({
  flag,
  env,
  saved,
}: {
  readonly flag?: boolean | undefined;
  readonly env: Io['env'];
  readonly saved?: Animation | undefined;
}): Animation {
  if (flag !== undefined) return flag ? 'always' : 'off';
  return animationEnv(env) ?? saved ?? 'on';
}

/** Whether `now` draws its picture: a screen reader reads it line by line. */
export type Picture = 'on' | 'off';

/** SKYCAST_PICTURE: on or off (see onOff). */
export function pictureEnv(env: Io['env']): Picture | undefined {
  return onOff(env.SKYCAST_PICTURE);
}

/** --no-picture, then SKYCAST_PICTURE, then the setting; on by default. */
export function resolvePicture({
  flag,
  env,
  saved,
}: {
  /** False with --no-picture; true and undefined say nothing. */
  readonly flag?: boolean | undefined;
  readonly env: Io['env'];
  readonly saved?: Picture | undefined;
}): Picture {
  if (flag === false) return 'off';
  return pictureEnv(env) ?? saved ?? 'on';
}

/** SKYCAST_THEME: dark or light. */
export function themeEnv(env: Io['env']): Theme | undefined {
  const value = env.SKYCAST_THEME?.trim().toLowerCase();
  return value === 'dark' || value === 'light' ? value : undefined;
}

/**
 * The background a terminal reports in COLORFGBG, as vim reads it: the
 * last field is the background's colour number, light when it is 7 or 9
 * to 15 ("0;15" is black on white). rxvt and Konsole set it; most
 * terminals, macOS's among them, don't.
 */
export function terminalTheme(env: Io['env']): Theme | undefined {
  const background = env.COLORFGBG?.split(';').at(-1)?.trim() ?? '';
  if (!/^\d{1,2}$/.test(background) || Number(background) > 15)
    return undefined;
  const colour = Number(background);
  return colour === 7 || colour >= 9 ? 'light' : 'dark';
}

/** SKYCAST_THEME, then the setting, then the terminal's word; dark by default. */
export function resolveTheme({
  env,
  saved,
}: {
  readonly env: Io['env'];
  readonly saved?: Theme | undefined;
}): Theme {
  return themeEnv(env) ?? saved ?? terminalTheme(env) ?? 'dark';
}
