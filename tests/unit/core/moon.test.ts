import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  MOON_PHASES,
  moonAge,
  moonIllumination,
  moonPhase,
} from '../../../src/core/moon.ts';

describe('moon', () => {
  it('names the eight phases, each centred on its point', () => {
    expect(
      [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875].map(moonPhase)
    ).toEqual(MOON_PHASES);
    // The slices are an eighth wide: new moon covers the turn of the month.
    expect(moonPhase(0.97)).toBe('new');
    expect(moonPhase(0.06)).toBe('new');
    expect(moonPhase(0.07)).toBe('waxing-crescent');
    // 13 December 2026 in Istanbul: moonrise 11:31, set 21:32.
    expect(moonPhase(0.13)).toBe('waxing-crescent');
  });

  it('copes with values outside 0–1', () => {
    expect(moonPhase(1.5)).toBe('full');
    expect(moonPhase(-0.25)).toBe('last-quarter');
  });

  it('gives the lit part of the disc', () => {
    expect(moonIllumination(0)).toBeCloseTo(0);
    expect(moonIllumination(0.25)).toBeCloseTo(0.5);
    expect(moonIllumination(0.5)).toBeCloseTo(1);
    expect(moonIllumination(0.13)).toBeCloseTo(0.158, 2);
  });

  it('counts whole days since new moon', () => {
    expect(moonAge(0)).toBe(0);
    expect(moonAge(0.13)).toBe(3);
    expect(moonAge(0.5)).toBe(14);
    expect(moonAge(0.999)).toBe(29);
  });

  it('stays in range for any phase', () => {
    fc.assert(
      fc.property(
        fc.double({ noNaN: true, noDefaultInfinity: true }),
        phase => {
          expect(MOON_PHASES).toContain(moonPhase(phase));
          const lit = moonIllumination(phase);
          expect(lit).toBeGreaterThanOrEqual(0);
          expect(lit).toBeLessThanOrEqual(1);
          const age = moonAge(phase);
          expect(Number.isInteger(age)).toBe(true);
          expect(age).toBeGreaterThanOrEqual(0);
          expect(age).toBeLessThanOrEqual(29);
        }
      )
    );
  });

  it('lights the waxing and the waning moon alike', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), phase => {
        expect(moonIllumination(1 - phase)).toBeCloseTo(
          moonIllumination(phase),
          12
        );
      })
    );
  });
});
