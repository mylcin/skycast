/**
 * The moon, from the phase the forecast gives for each day: 0 is new moon,
 * 0.25 first quarter, 0.5 full and 0.75 last quarter.
 */

export type MoonPhase =
  | 'new'
  | 'waxing-crescent'
  | 'first-quarter'
  | 'waxing-gibbous'
  | 'full'
  | 'waning-gibbous'
  | 'last-quarter'
  | 'waning-crescent';

/** In order, starting at new moon. */
export const MOON_PHASES: readonly MoonPhase[] = [
  'new',
  'waxing-crescent',
  'first-quarter',
  'waxing-gibbous',
  'full',
  'waning-gibbous',
  'last-quarter',
  'waning-crescent',
];

/** Days from one new moon to the next, on average. */
export const SYNODIC_MONTH = 29.530588853;

/** 0 ≤ phase < 1, whatever the input. */
const normal = (phase: number): number => ((phase % 1) + 1) % 1;

/**
 * The named phase: eight equal slices centred on new, first quarter, full
 * and last quarter, so "full moon" covers the day and a half around it.
 */
export function moonPhase(phase: number): MoonPhase {
  const index = Math.floor(normal(phase) * 8 + 0.5) % 8;
  return MOON_PHASES[index] ?? 'new';
}

/** The lit fraction of the disc, 0 to 1. */
export function moonIllumination(phase: number): number {
  return (1 - Math.cos(2 * Math.PI * normal(phase))) / 2;
}

/** Whole days since new moon, 0 to 29 (wttr.in's "moon day"). */
export function moonAge(phase: number): number {
  return Math.floor(normal(phase) * SYNODIC_MONTH);
}
