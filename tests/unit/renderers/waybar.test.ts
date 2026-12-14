import { describe, expect, it } from 'vitest';
import type { WeatherReport } from '../../../src/core/models.ts';
import { parseStatusFormat } from '../../../src/renderers/status-line.ts';
import { renderWaybar, waybarModule } from '../../../src/renderers/waybar.ts';
import { context, decemberReport } from '../../helpers/reports.ts';

const AT = new Date('2026-12-13T20:45:00Z');
const report = await decemberReport();
const withCode = (weatherCode: number, isDay = true): WeatherReport => ({
  ...report,
  current: { ...report.current!, weatherCode, isDay },
});

describe('waybarModule', () => {
  it('fills text, tooltip, classes and alt', () => {
    const module = waybarModule(report, context(), AT);
    expect(module.text).toBe('🌙 3°C');
    expect(module.class).toEqual(['clear', 'night']);
    expect(module.alt).toBe('clear-night');
    expect(module.tooltip.split('\n')).toEqual([
      'Istanbul, Türkiye',
      '41.01°N, 28.95°E · Sun 13 Dec 23:45',
      '',
      'Clear',
      '3°C  feels like 1°',
      'Wind ← 3 km/h E · gusts 4 km/h',
      'Humidity 86%',
      'Today 3° to 7° · rain 100% (3.3 mm)',
      'Sunrise 08:20 · Sunset 17:36 · Daylight 9h 16m (-36s)',
      'Moon Waxing crescent · 16% lit',
    ]);
  });

  it('groups conditions into a few classes', () => {
    const kind = (code: number) => waybarModule(withCode(code), context(), AT);
    expect(kind(51).class).toEqual(['rain']);
    expect(kind(51).alt).toBe('drizzle');
    expect(kind(66).class).toEqual(['rain']);
    expect(kind(75).class).toEqual(['snow']);
    expect(kind(95).class).toEqual(['storm']);
    expect(kind(45).class).toEqual(['fog']);
  });

  it('marks data shown because the service could not be reached', () => {
    const stale: WeatherReport = {
      ...report,
      freshness: { ...report.freshness, stale: true, staleBecause: 'offline' },
    };
    expect(waybarModule(stale, context(), AT).class).toEqual([
      'clear',
      'night',
      'stale',
    ]);
  });

  it('escapes Pango markup in the text and the tooltip', () => {
    const odd: WeatherReport = {
      ...report,
      location: { ...report.location, name: 'Tom & <Jerry>' },
    };
    const module = waybarModule(odd, context(), AT, parseStatusFormat('3'));
    expect(module.text).toBe('Tom &amp; &lt;Jerry&gt;: 🌙 3°C');
    expect(module.tooltip).toContain('Tom &amp; &lt;Jerry&gt;');
    expect(module.tooltip).not.toContain('<');
  });

  it('never colours, and says little without current conditions', () => {
    const coloured = context({ color: 3 });
    expect(renderWaybar(report, coloured, AT)).not.toContain('\u001b');
    const empty = waybarModule({ ...report, current: null }, context(), AT);
    expect(empty).toEqual({
      text: '– –',
      tooltip: '',
      class: ['unknown'],
      alt: 'unknown',
    });
  });

  it('is one line of JSON', () => {
    const line = renderWaybar(report, context(), AT);
    expect(line.endsWith('\n')).toBe(true);
    expect(line.slice(0, -1)).not.toContain('\n');
    expect(JSON.parse(line)).toMatchObject({ text: '🌙 3°C' });
  });
});
