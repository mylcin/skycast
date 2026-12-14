import { describe, expect, it } from 'vitest';
import { conditionGroup } from '../../../src/core/conditions.ts';
import {
  isSimulatedCondition,
  simulate,
  SIMULATED,
  SIMULATED_CONDITIONS,
} from '../../../src/core/simulate.ts';
import { PICTURE_NAMES, pictureFor } from '../../../src/renderers/ascii-art.ts';
import { istanbulReport } from '../../helpers/reports.ts';

describe('simulate', () => {
  it('replaces the condition, and the time of day with --night', async () => {
    const report = await istanbulReport();
    const snow = simulate(report, { simulate: 'snow', night: true });
    expect(snow.current).toMatchObject({ weatherCode: 73, isDay: false });
    expect(snow.current?.temperature).toBe(report.current?.temperature);
    expect(simulate(report, {})).toBe(report);
    expect(
      simulate({ ...report, current: null }, { simulate: 'rain' }).current
    ).toBeNull();
  });

  it('can show every picture', () => {
    const pictures = new Set(
      SIMULATED_CONDITIONS.flatMap(name => [
        pictureFor(SIMULATED[name], true),
        pictureFor(SIMULATED[name], false),
      ])
    );
    // All but the picture for an unknown code.
    expect(pictures.size).toBe(PICTURE_NAMES.length - 1);
    expect(pictures).not.toContain('unknown');
    for (const name of SIMULATED_CONDITIONS)
      expect(conditionGroup(SIMULATED[name])).not.toBe('unknown');
  });

  it('knows its own names only', () => {
    expect(isSimulatedCondition('heavy-rain')).toBe(true);
    expect(isSimulatedCondition('toString')).toBe(false);
  });
});
