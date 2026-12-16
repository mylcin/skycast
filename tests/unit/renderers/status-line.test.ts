import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { WMO_CODES } from '../../../src/core/conditions.ts';
import type { WeatherReport } from '../../../src/core/models.ts';
import {
  parseStatusFormat,
  renderStatusLine,
  STATUS_CODES,
  StatusFormatError,
  type StatusPart,
} from '../../../src/renderers/status-line.ts';
import {
  context,
  decemberReport,
  istanbulReport,
} from '../../helpers/reports.ts';

/** The fixture is read at 00:30 on 27 September in Istanbul. */
const NOW = new Date('2026-09-26T21:30:00Z');
const report = await istanbulReport();

const line = (
  format: string,
  from: WeatherReport = report,
  options: Parameters<typeof context>[0] = {}
): string =>
  renderStatusLine(parseStatusFormat(format), from, context(options), NOW);

const failure = (format: string): StatusFormatError => {
  try {
    parseStatusFormat(format);
  } catch (error) {
    if (error instanceof StatusFormatError) return error;
    throw error;
  }
  throw new Error(`"${format}" parsed`);
};

describe('parseStatusFormat', () => {
  it('reads text and codes, with %% as a percent sign', () => {
    expect(parseStatusFormat('%l: %t (100%%)')).toEqual([
      { code: 'l' },
      { text: ': ' },
      { code: 't' },
      { text: ' (100%)' },
    ]);
  });

  it('drops the trailing \\n that wttr.in examples end with', () => {
    expect(parseStatusFormat('%t\\n')).toEqual([{ code: 't' }]);
  });

  it('knows wttr.in’s presets 1 to 4', () => {
    for (const preset of ['1', '2', '3', '4']) {
      expect(parseStatusFormat(preset).length).toBeGreaterThan(1);
    }
    expect(parseStatusFormat(' 3 ')).toEqual(parseStatusFormat('3'));
  });

  it('reads the names every object has as text, not as presets', () => {
    for (const name of [
      'valueOf',
      'toString',
      'constructor',
      '__proto__',
      'hasOwnProperty',
    ]) {
      expect(parseStatusFormat(name)).toEqual([{ text: name }]);
    }
  });

  it('rejects codes it does not know, and a % with no code', () => {
    expect(failure('%t %q')).toMatchObject({ code: 'q' });
    expect(failure('100%')).toMatchObject({ code: '' });
  });

  /** Any text, with plenty of the characters that mean something here. */
  const prose = fc.string({
    unit: fc.oneof(
      fc.constantFrom('%', ' ', '\\'),
      fc.string({ unit: 'grapheme', minLength: 1, maxLength: 1 })
    ),
  });

  it('reads back any format written as text and codes', () => {
    const piece = fc.oneof(
      prose.map(text => ({ text })),
      fc.constantFrom(...STATUS_CODES).map(code => ({ code }))
    );
    fc.assert(
      fc.property(fc.array(piece), pieces => {
        const spec = pieces
          .map(p => ('code' in p ? `%${p.code}` : p.text.replaceAll('%', '%%')))
          .join('');
        // Presets and the trailing \n have their own tests.
        fc.pre(!/^\s*[1-4]\s*$/.test(spec) && !spec.endsWith('\\n'));
        // Neighbouring text runs together; empty text leaves no part.
        const parts: StatusPart[] = [];
        for (const p of pieces) {
          const last = parts.at(-1);
          if ('code' in p) parts.push(p);
          else if (last && 'text' in last)
            parts[parts.length - 1] = { text: last.text + p.text };
          else if (p.text) parts.push(p);
        }
        expect(parseStatusFormat(spec)).toEqual(parts);
      })
    );
  });

  it('names the first unknown code in any format', () => {
    const unknown = fc
      .integer({ min: 0, max: 0xffff })
      .map(unit => String.fromCharCode(unit))
      .filter(
        c => c !== '%' && !(STATUS_CODES as readonly string[]).includes(c)
      );
    fc.assert(
      fc.property(prose, unknown, (before, code) => {
        const spec = `${before.replaceAll('%', '%%')}%${code}`;
        expect(failure(spec)).toMatchObject({ code });
      })
    );
  });
});

describe('renderStatusLine', () => {
  it('matches wttr.in’s presets', () => {
    expect(line('1')).toBe('☁️ 19°C');
    expect(line('2')).toBe('☁️ 🌡️19°C 🌬️↙18 km/h');
    expect(line('3')).toBe('Istanbul: ☁️ 19°C');
    expect(line('4')).toBe('Istanbul: ☁️ 🌡️19°C 🌬️↙18 km/h');
  });

  it('fills every code', () => {
    const all = Object.fromEntries(
      STATUS_CODES.map(code => [code, line(`%${code}`)])
    );
    expect(all).toEqual({
      c: '☁️',
      C: 'Overcast',
      x: 'mmm',
      h: '78%',
      t: '19°C',
      f: '19°C',
      H: '20°C',
      L: '18°C',
      w: '↙18 km/h',
      l: 'Istanbul',
      // This answer predates the moon and dew point; see the test below.
      m: '–',
      M: '–',
      p: '0.0 mm',
      P: '1018 hPa',
      e: '–',
      u: '0',
      // Computed: civil dawn, solar noon and civil dusk.
      D: '06:30',
      S: '06:56',
      z: '12:56',
      s: '18:53',
      d: '19:23',
      // The place's clock, not the machine's.
      T: '00:30',
      Z: 'Europe/Istanbul',
    });
  });

  it('shows the moon and the dew point', async () => {
    const december = await decemberReport();
    const at = new Date('2026-12-13T20:45:00Z');
    const say = (format: string, unicode = true) =>
      renderStatusLine(
        parseStatusFormat(format),
        december,
        context({ unicode }),
        at
      );
    // A waxing crescent, three days after new moon; dew point 0.8 °C.
    expect(say('%m %M %e')).toBe('🌒 3 1°C');
    expect(say('%m', false)).toBe('WXC');
  });

  it('drops emoji and arrows without Unicode', () => {
    expect(line('4', report, { unicode: false })).toBe(
      'Istanbul: mmm 19°C 18 km/h NE'
    );
  });

  it('speaks the UI language and the report’s units', async () => {
    expect(
      line('%l %C %h %p', await istanbulReport('metric', 'tr'), { lang: 'tr' })
    ).toBe('İstanbul Kapalı %78 0,0 mm');
    expect(line('%t %w %P', await istanbulReport('imperial'))).toBe(
      '67°F ↙11 mph 30.07 inHg'
    );
  });

  it('picks the emoji by day and night', () => {
    const at = (weatherCode: number, isDay: boolean) =>
      line('%c', {
        ...report,
        current: { ...report.current!, weatherCode, isDay },
      });
    expect(at(0, true)).toBe('☀️');
    expect(at(0, false)).toBe('🌙');
    expect(at(80, true)).toBe('🌦️');
    expect(at(80, false)).toBe('🌧️');
    expect(at(95, true)).toBe('⛈️');
    expect(at(42, true)).toBe('✨');
  });

  it('has an emoji and a plain mark for every WMO code', () => {
    const sky = (weatherCode: number, isDay = true) => {
      const at = {
        ...report,
        current: { ...report.current!, weatherCode, isDay },
      };
      return `${line('%c', at)} ${line('%x', at)}`;
    };
    expect(
      Object.fromEntries(
        [0, 1, 2, 3, 45, 51, 61, 65, 66, 71, 75, 95].map(code => [
          code,
          sky(code),
        ])
      )
    ).toEqual({
      0: '☀️ o',
      1: '🌤️ o',
      2: '⛅ m',
      3: '☁️ mmm',
      45: '🌫️ =',
      51: '🌦️ /',
      61: '🌧️ //',
      65: '🌧️ ///',
      66: '🌧️ x',
      71: '🌨️ *',
      75: '❄️ **',
      95: '⛈️ !/',
    });
    expect(sky(2, false)).toBe('☁️ m');
    expect(sky(51, false)).toBe('🌧️ /');
    for (const code of WMO_CODES) {
      for (const isDay of [true, false]) {
        expect(sky(code, isDay)).not.toMatch(/✨|\?/);
      }
    }
  });

  it('falls back to the data’s clock without a known time zone', () => {
    const lost = {
      ...report,
      location: { ...report.location, timezone: 'Nowhere/Land' },
    };
    expect(line('%T', lost)).toBe('00:30');
  });

  it('shows a dash for data that is missing', () => {
    expect(line('%t %h %S', { ...report, current: null, daily: [] })).toBe(
      '– – –'
    );
    expect(
      line('%p', {
        ...report,
        current: { ...report.current!, precipitation: null },
      })
    ).toBe('–');
  });

  it('colours temperatures only when colour is on', () => {
    expect(line('%t', report, { color: 3 })).toContain('\u001b[38;2;');
    expect(line('%t')).toBe('19°C');
  });
});
