import { describe, expect, it } from 'vitest';
import {
  animationEnv,
  pictureEnv,
  resolveAnimation,
  resolveLang,
  resolvePicture,
  resolveTheme,
  resolveUnits,
  scanLang,
  systemLocale,
  systemTimeZone,
  terminalTheme,
  themeEnv,
} from '../../../src/cli/settings.ts';

describe('systemLocale', () => {
  it('reads POSIX locale variables in priority order', () => {
    expect(systemLocale({ LANG: 'tr_TR.UTF-8' })).toBe('tr-TR');
    expect(systemLocale({ LC_ALL: 'de_DE', LANG: 'tr_TR' })).toBe('de-DE');
    expect(systemLocale({ LC_MESSAGES: 'fr_FR.UTF-8', LANG: 'tr_TR' })).toBe(
      'fr-FR'
    );
  });

  it('treats empty variables as unset', () => {
    expect(
      systemLocale({ LC_ALL: '', LC_MESSAGES: '', LANG: 'tr_TR.UTF-8' })
    ).toBe('tr-TR');
  });

  it('falls back to Intl for C and POSIX', () => {
    expect(systemLocale({ LANG: 'C' })).toBe(
      Intl.DateTimeFormat().resolvedOptions().locale
    );
    expect(systemLocale({ LANG: 'POSIX.UTF-8' })).toBe(
      Intl.DateTimeFormat().resolvedOptions().locale
    );
  });
});

describe('systemTimeZone', () => {
  it('reads TZ, including the ":Area/City" form', () => {
    expect(systemTimeZone({ TZ: 'America/Chicago' })).toBe('America/Chicago');
    expect(systemTimeZone({ TZ: ':Europe/Istanbul' })).toBe('Europe/Istanbul');
    expect(systemTimeZone({})).toBe(
      Intl.DateTimeFormat().resolvedOptions().timeZone
    );
  });
});

describe('scanLang', () => {
  it('finds --lang before commander runs', () => {
    expect(scanLang(['now', '--lang', 'tr'])).toBe('tr');
    expect(scanLang(['-l', 'en', 'now'])).toBe('en');
    expect(scanLang(['--lang=tr'])).toBe('tr');
    expect(scanLang(['now', 'Istanbul'])).toBeUndefined();
    expect(scanLang(['now', '--', '--lang', 'tr'])).toBeUndefined();
    expect(scanLang(['-ltr', 'now'])).toBe('tr');
    expect(scanLang(['-cl', 'tr', 'now'])).toBe('tr');
    expect(scanLang(['--lang', 'en', '--lang', 'tr'])).toBe('tr');
  });
});

describe('resolveLang', () => {
  it('prefers the flag, then SKYCAST_LANG, then the saved value, then the system', () => {
    expect(
      resolveLang({ flag: 'tr', env: { SKYCAST_LANG: 'en' }, saved: 'en' })
    ).toBe('tr');
    expect(resolveLang({ env: { SKYCAST_LANG: 'tr' }, saved: 'en' })).toBe(
      'tr'
    );
    expect(resolveLang({ env: { LANG: 'tr_TR' }, saved: 'en' })).toBe('en');
    expect(resolveLang({ env: { LANG: 'tr_TR.UTF-8' } })).toBe('tr');
    expect(resolveLang({ env: { LANG: 'de_DE' } })).toBe('en');
  });

  it('ignores values it does not know', () => {
    expect(
      resolveLang({ flag: 'fr', env: { SKYCAST_LANG: 'xx', LANG: 'tr_TR' } })
    ).toBe('tr');
  });
});

describe('resolveUnits', () => {
  it('prefers the flag, then SKYCAST_UNITS, then the saved value, then the locale', () => {
    const env = { LANG: 'en_US', TZ: 'America/New_York' };
    expect(resolveUnits({ flag: 'metric', env, saved: 'imperial' })).toBe(
      'metric'
    );
    expect(
      resolveUnits({
        env: { ...env, SKYCAST_UNITS: 'metric' },
        saved: 'imperial',
      })
    ).toBe('metric');
    expect(resolveUnits({ env, saved: 'metric' })).toBe('metric');
    expect(resolveUnits({ env })).toBe('imperial');
    expect(
      resolveUnits({ env: { LANG: 'tr_TR', TZ: 'Europe/Istanbul' } })
    ).toBe('metric');
  });
});

describe('resolveAnimation', () => {
  it('reads SKYCAST_ANIMATION loosely and ignores what it can’t read', () => {
    for (const value of ['1', 'on', 'TRUE', ' yes '])
      expect(animationEnv({ SKYCAST_ANIMATION: value })).toBe('on');
    for (const value of ['0', 'off', 'false', 'No'])
      expect(animationEnv({ SKYCAST_ANIMATION: value })).toBe('off');
    for (const value of ['always', ' Always '])
      expect(animationEnv({ SKYCAST_ANIMATION: value })).toBe('always');
    for (const value of ['', 'maybe', undefined])
      expect(animationEnv({ SKYCAST_ANIMATION: value })).toBeUndefined();
  });

  it('takes the flag, then the environment, then the setting; on by default', () => {
    const env = { SKYCAST_ANIMATION: 'on' };
    expect(resolveAnimation({ env: {} })).toBe('on');
    expect(resolveAnimation({ env: {}, saved: 'off' })).toBe('off');
    expect(resolveAnimation({ env: {}, saved: 'always' })).toBe('always');
    expect(resolveAnimation({ env: { SKYCAST_ANIMATION: '0' } })).toBe('off');
    expect(
      resolveAnimation({ env: { SKYCAST_ANIMATION: 'always' }, saved: 'off' })
    ).toBe('always');
    expect(resolveAnimation({ env, saved: 'off' })).toBe('on');
    expect(resolveAnimation({ flag: false, env, saved: 'always' })).toBe('off');
    // --animate plays every time, whatever the weather or the setting.
    expect(resolveAnimation({ flag: true, env: {}, saved: 'off' })).toBe(
      'always'
    );
  });
});

describe('resolvePicture', () => {
  it('reads SKYCAST_PICTURE as loosely as SKYCAST_ANIMATION', () => {
    expect(pictureEnv({ SKYCAST_PICTURE: ' Yes ' })).toBe('on');
    expect(pictureEnv({ SKYCAST_PICTURE: '0' })).toBe('off');
    for (const value of ['', 'always', undefined])
      expect(pictureEnv({ SKYCAST_PICTURE: value })).toBeUndefined();
  });

  it('takes --no-picture, then the environment, then the setting', () => {
    const off = { SKYCAST_PICTURE: 'off' };
    expect(resolvePicture({ env: {} })).toBe('on');
    expect(resolvePicture({ env: {}, saved: 'off' })).toBe('off');
    expect(resolvePicture({ env: off, saved: 'on' })).toBe('off');
    expect(
      resolvePicture({ env: { SKYCAST_PICTURE: 'on' }, saved: 'off' })
    ).toBe('on');
    expect(
      resolvePicture({ flag: false, env: { SKYCAST_PICTURE: 'on' } })
    ).toBe('off');
    // Commander's default for a lone --no-picture: not asked for.
    expect(resolvePicture({ flag: true, env: {}, saved: 'off' })).toBe('off');
  });
});

describe('resolveTheme', () => {
  it('reads SKYCAST_THEME and ignores what it can’t read', () => {
    expect(themeEnv({ SKYCAST_THEME: 'light' })).toBe('light');
    expect(themeEnv({ SKYCAST_THEME: ' Dark ' })).toBe('dark');
    for (const value of ['', 'solarized', undefined])
      expect(themeEnv({ SKYCAST_THEME: value })).toBeUndefined();
  });

  it('reads the background from COLORFGBG as vim does', () => {
    const theme = (value?: string) => terminalTheme({ COLORFGBG: value });
    // White, light grey and the bright colours are light backgrounds.
    for (const value of ['0;15', '0;7', '11;9', '0;default;15', '0;15 '])
      expect(theme(value), value).toBe('light');
    // Black, the dark colours and dark grey (8).
    for (const value of ['15;0', '7;4', '15;8', '15;default;0'])
      expect(theme(value), value).toBe('dark');
    // Words, the 256-colour range and nothing at all say nothing.
    for (const value of [
      'default;default',
      '0;16',
      '0;255',
      '',
      '15;',
      undefined,
    ])
      expect(theme(value), String(value)).toBeUndefined();
  });

  it('takes SKYCAST_THEME, then the setting, then the terminal; dark by default', () => {
    const light = { COLORFGBG: '0;15' };
    expect(resolveTheme({ env: {} })).toBe('dark');
    expect(resolveTheme({ env: light })).toBe('light');
    expect(resolveTheme({ env: light, saved: 'dark' })).toBe('dark');
    expect(resolveTheme({ env: {}, saved: 'light' })).toBe('light');
    expect(
      resolveTheme({ env: { ...light, SKYCAST_THEME: 'dark' }, saved: 'light' })
    ).toBe('dark');
  });
});
