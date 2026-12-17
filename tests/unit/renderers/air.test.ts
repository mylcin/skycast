import { describe, expect, it } from 'vitest';
import type { AirQuality } from '../../../src/core/models.ts';
import {
  airJson,
  airLine,
  renderAir,
  renderAirCompact,
} from '../../../src/renderers/air.ts';
import {
  AIR_AT,
  airReport,
  context,
  springPollen,
} from '../../helpers/reports.ts';

const noPollen = (air: AirQuality): AirQuality => ({
  ...air,
  daily: air.daily.map(day => ({
    ...day,
    pollen: {
      alder: null,
      birch: null,
      grass: null,
      mugwort: null,
      olive: null,
      ragweed: null,
    },
  })),
});

describe('air view', () => {
  it.each(['en', 'tr'] as const)(
    'draws the index, the days and pollen · %s',
    async lang => {
      const report = await airReport(springPollen, lang);
      expect(
        renderAir(report, 'metric', context({ lang }), AIR_AT)
      ).toMatchSnapshot();
    }
  );

  it('leads with the US AQI in imperial units', async () => {
    const view = renderAir(await airReport(), 'imperial', context(), AIR_AT);
    expect(view).toContain('Unhealthy for sensitive groups\nUS AQI 119');
    expect(view).toContain('EAQI 52 Moderate');
    expect(view).toContain('peak US AQI 155 at 23:00');
  });

  it('says when each day is at its worst', async () => {
    const en = renderAir(await airReport(), 'metric', context(), AIR_AT);
    expect(en).toContain('Today     Extremely poor · peak EAQI 122 at 23:00');
    expect(en).toContain('Tomorrow  Extremely poor · peak EAQI 116 at 00:00');
    const tr = renderAir(
      await airReport(undefined, 'tr'),
      'metric',
      context({ lang: 'tr' }),
      AIR_AT
    );
    expect(tr).toContain(
      'Bugün  Son derece kötü · en yüksek EAQI 122, saat 23:00'
    );
  });

  it('keeps the peak and drops its hour where both don’t fit', async () => {
    const report = await airReport();
    const at = (width: number) =>
      renderAir(report, 'metric', context({ width }), AIR_AT);
    expect(at(49)).toContain(
      'Today     Extremely poor · peak EAQI 122 at 23:00\n'
    );
    expect(at(48)).toContain('Today     Extremely poor · peak EAQI 122\n');
    expect(at(39)).toContain('Today     Extremely poor\n');
    const tr = renderAir(
      await airReport(undefined, 'tr'),
      'metric',
      context({ lang: 'tr', width: 50 }),
      AIR_AT
    );
    expect(tr).toContain('Bugün  Son derece kötü · en yüksek EAQI 122\n');
  });

  it('says one line when no pollen is in the air', async () => {
    const view = renderAir(await airReport(), 'metric', context(), AIR_AT);
    expect(view).toContain('\nNo pollen in the air.\n');
  });

  it('explains places without a pollen forecast', async () => {
    const view = renderAir(
      await airReport(noPollen),
      'metric',
      context(),
      AIR_AT
    );
    expect(view).toContain('CAMS forecasts pollen for Europe only');
  });

  it('says so when there is no data at all', async () => {
    const empty = await airReport(air => ({
      ...air,
      current: null,
      daily: [],
    }));
    const view = renderAir(empty, 'metric', context(), AIR_AT);
    expect(view).toContain('No air-quality data for this place.');
    expect(renderAirCompact(empty, 'metric', context(), AIR_AT)).toBe(
      'Istanbul  No air-quality data for this place.\n'
    );
  });

  it('says the hour has no reading when only the hour is missing', async () => {
    const gap = await airReport(air => ({
      ...air,
      current: air.current && {
        ...air.current,
        europeanAqi: null,
        pm25: null,
        pm10: null,
      },
    }));
    const view = renderAir(gap, 'metric', context(), AIR_AT);
    expect(view).toContain('No reading for this hour yet.');
    expect(view).not.toContain('No air-quality data for this place.');
    expect(view).toMatch(/Today +Extremely poor/);
  });

  it('fits narrow terminals', async () => {
    const view = renderAir(
      await airReport(springPollen),
      'metric',
      context({ width: 40 }),
      AIR_AT
    );
    for (const line of view.trimEnd().split('\n'))
      expect(line.length).toBeLessThanOrEqual(40);
  });
});

describe('air line in now', () => {
  it('names the band and the index, and pollen from moderate up', async () => {
    const plain = await airReport();
    expect(airLine(plain, 'metric', context(), '2026-12-14', 80)).toBe(
      'Air quality moderate · EAQI 52'
    );
    const spring = await airReport(springPollen);
    expect(airLine(spring, 'metric', context(), '2026-12-14', 80)).toBe(
      'Air quality moderate · EAQI 52 · birch pollen high'
    );
    // Not "Hava Orta": on its own, "hava" reads as the weather.
    expect(
      airLine(spring, 'metric', context({ lang: 'tr' }), '2026-12-14', 80)
    ).toBe('Hava kalitesi orta · EAQI 52 · huş poleni yüksek');
    // Low pollen alone is not worth a mention.
    const olive = await airReport(air => {
      const spring = springPollen(air);
      return {
        ...spring,
        daily: spring.daily.map(d => ({
          ...d,
          pollen: { ...d.pollen, birch: 0, grass: 0 },
        })),
      };
    });
    expect(airLine(olive, 'metric', context(), '2026-12-14', 80)).toBe(
      'Air quality moderate · EAQI 52'
    );
  });

  it('is left out without current data, and drops pollen when narrow', async () => {
    const none = await airReport(air => ({ ...air, current: null }));
    expect(airLine(none, 'metric', context(), '2026-12-14', 80)).toBeNull();
    const spring = await airReport(springPollen);
    expect(airLine(spring, 'metric', context(), '2026-12-14', 30)).toBe(
      'Air quality moderate · EAQI 52'
    );
    // Narrower still, the band stays and the number goes.
    expect(airLine(spring, 'metric', context(), '2026-12-14', 26)).toBe(
      'Air quality moderate'
    );
  });

  it('colours the band', async () => {
    const line = airLine(
      await airReport(),
      'metric',
      context({ color: 3 }),
      '2026-12-14',
      80
    );
    expect(line).toContain('\u001b[38;2;215;190;60mmoderate');
  });
});

describe('air JSON', () => {
  it('has both indices with their bands, and pollen by kind', async () => {
    const json = airJson(await airReport(springPollen), context().t);
    expect(json.current).toMatchObject({
      europeanAqi: { value: 52, level: 'moderate', description: 'Moderate' },
      usAqi: { value: 119, level: 'sensitive' },
      pm25: 32,
    });
    expect(json.daily).toMatchObject([
      {
        date: '2026-12-14',
        europeanAqiMax: {
          value: 122,
          level: 'extremely-poor',
          time: '2026-12-14T23:00',
        },
        pollen: {
          birch: { grains: 85, level: 'high' },
          grass: { grains: 24, level: 'moderate' },
          olive: { grains: 3, level: 'low' },
          alder: { grains: 0, level: 'none' },
        },
      },
      { date: '2026-12-15', pollen: { birch: { level: 'very-high' } } },
    ]);
  });
});
