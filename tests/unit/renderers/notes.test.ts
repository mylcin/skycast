import { describe, expect, it } from 'vitest';
import type { WeatherReport } from '../../../src/core/models.ts';
import { renderCurrent } from '../../../src/renderers/current.ts';
import { nowJson } from '../../../src/renderers/json.ts';
import { MGM_WARNINGS, renderNotes } from '../../../src/renderers/notes.ts';
import { waybarModule } from '../../../src/renderers/waybar.ts';
import { context, istanbulReport, place } from '../../helpers/reports.ts';

const base = await istanbulReport();

/** Frost tomorrow, a wet day so ice too, and rain from the third hour on. */
const frosty: WeatherReport = {
  ...base,
  hourly: base.hourly.map((hour, i) =>
    i >= 2
      ? { ...hour, precipitationProbability: 70, precipitation: 0.8 }
      : hour
  ),
  daily: base.daily.map((day, i) =>
    i === 1 ? { ...day, temperatureMin: -1.6 } : day
  ),
};

describe('notes under now', () => {
  it('marks every advisory as unofficial and links MGM in Turkey', () => {
    expect(renderNotes(frosty, context())).toEqual([
      '! Tomorrow: frost likely, low -2° (not an official warning)',
      '! Tomorrow: icy roads possible (not an official warning)',
      `  Official warnings: ${MGM_WARNINGS}`,
      'Take an umbrella if you are out after 02:00.',
    ]);
  });

  it('speaks Turkish', () => {
    expect(renderNotes(frosty, context({ lang: 'tr' }))).toEqual([
      '! Yarın: don bekleniyor, en düşük -2° (resmî uyarı değildir)',
      '! Yarın: buzlanma olabilir (resmî uyarı değildir)',
      `  Resmî uyarılar: ${MGM_WARNINGS}`,
      '02:00 sonrasında dışarıdaysanız şemsiye alın.',
    ]);
  });

  it('links official warnings only for places in Turkey', () => {
    const paris = { ...frosty, location: place('geo-paris-france-en') };
    const lines = renderNotes(paris, context());
    expect(lines.join('\n')).not.toContain('mgm.gov.tr');
    expect(lines[0]).toContain('(not an official warning)');
  });

  it('keeps the label when narrow, on its own line', () => {
    const lines = renderNotes(frosty, context({ width: 30 }));
    expect(lines.slice(0, 3)).toEqual([
      '! Tomorrow: frost likely, low',
      '-2°',
      '  (not an official warning)',
    ]);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(30);
  });

  it('colours advisories as warnings', () => {
    const [first] = renderNotes(frosty, context({ color: 1 }));
    expect(first).toContain('\u001b[33m! Tomorrow');
  });

  it('shows in now, but not in the Waybar tooltip', () => {
    const view = renderCurrent(frosty, context());
    expect(view).toContain('\n\n! Tomorrow: frost likely');
    expect(view).toContain('Take an umbrella');
    const { tooltip } = waybarModule(
      frosty,
      context(),
      new Date('2026-09-26T21:30:00Z')
    );
    expect(tooltip).not.toContain('frost');
    expect(tooltip).not.toContain('umbrella');
    expect(renderCurrent(base, context())).not.toContain('official');
  });

  it('adds tips and advisories to JSON', () => {
    const json = nowJson(frosty, context().t);
    expect(json.tips).toEqual([
      {
        kind: 'umbrella',
        from: frosty.hourly[2]?.time,
        thisHour: false,
        description: 'Take an umbrella if you are out after 02:00.',
      },
    ]);
    expect(json.advisories).toEqual([
      {
        kind: 'frost',
        date: frosty.daily[1]?.date,
        low: -1.6,
        official: false,
        description: 'Tomorrow: frost likely, low -2°',
      },
      {
        kind: 'ice',
        date: frosty.daily[1]?.date,
        official: false,
        description: 'Tomorrow: icy roads possible',
      },
    ]);
    expect(nowJson(base, context().t)).toMatchObject({
      tips: [],
      advisories: [],
    });
  });
});
