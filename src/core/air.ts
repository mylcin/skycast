import type { AirDay, AirReport, PollenKind } from './models.ts';

/**
 * Air-quality and pollen classes. Every threshold is here, with its source,
 * and docs/thresholds.md publishes the same tables.
 */

/**
 * European Air Quality Index bands, as Open-Meteo computes the index from
 * the EEA's 2024 thresholds: 0–20 good, 20–40 fair, 40–60 moderate, 60–80
 * poor, 80–100 very poor, above 100 extremely poor.
 * https://open-meteo.com/en/docs/air-quality-api
 */
export const EUROPEAN_AQI_LEVELS = [
  'good',
  'fair',
  'moderate',
  'poor',
  'very-poor',
  'extremely-poor',
] as const;
export type EuropeanAqiLevel = (typeof EUROPEAN_AQI_LEVELS)[number];
const EUROPEAN_AQI_UPPER = [20, 40, 60, 80, 100];

/**
 * US EPA AQI categories: 0–50 good, 51–100 moderate, 101–150 unhealthy for
 * sensitive groups, 151–200 unhealthy, 201–300 very unhealthy, 301+
 * hazardous. https://www.airnow.gov/aqi/aqi-basics/
 */
export const US_AQI_LEVELS = [
  'good',
  'moderate',
  'sensitive',
  'unhealthy',
  'very-unhealthy',
  'hazardous',
] as const;
export type UsAqiLevel = (typeof US_AQI_LEVELS)[number];
const US_AQI_UPPER = [50, 100, 150, 200, 300];

/** The band whose upper bound (inclusive) the value doesn't exceed. */
function band<T>(
  value: number,
  upper: readonly number[],
  levels: readonly T[]
): T {
  const index = upper.findIndex(bound => value <= bound);
  return levels[index === -1 ? upper.length : index] as T;
}

export const europeanAqiLevel = (value: number): EuropeanAqiLevel =>
  band(value, EUROPEAN_AQI_UPPER, EUROPEAN_AQI_LEVELS);

export const usAqiLevel = (value: number): UsAqiLevel =>
  band(value, US_AQI_UPPER, US_AQI_LEVELS);

export const POLLEN_KINDS: readonly PollenKind[] = [
  'alder',
  'birch',
  'grass',
  'mugwort',
  'olive',
  'ragweed',
];

export const POLLEN_LEVELS = [
  'none',
  'low',
  'moderate',
  'high',
  'very-high',
] as const;
export type PollenLevel = (typeof POLLEN_LEVELS)[number];

/**
 * Lower bounds, in grains/m³ as a daily mean, of the low, moderate, high
 * and very high classes.
 *
 * Alder, birch, grass, mugwort and ragweed: MeteoSwiss, "Belastungsklassen
 * der allergenen Pollenarten".
 * https://www.meteoswiss.admin.ch/dam/jcr:43b4f361-8bc1-4af7-a232-c126de0f2f80/Belastungsklassen-der-allergenen-Pollenarten_E.pdf
 *
 * Olive: the Spanish Aerobiology Network (Galán et al., 2007): low 1–50,
 * moderate 51–200, high above 200, with no very high class.
 */
export const POLLEN_CLASSES: Readonly<
  Record<PollenKind, readonly [number, number, number, number]>
> = {
  alder: [1, 11, 70, 250],
  birch: [1, 11, 70, 300],
  grass: [1, 20, 50, 150],
  mugwort: [1, 6, 15, 50],
  olive: [1, 51, 201, Infinity],
  ragweed: [1, 6, 11, 40],
};

export function pollenLevel(kind: PollenKind, grains: number): PollenLevel {
  const bounds = POLLEN_CLASSES[kind];
  let level = 0;
  for (const [i, bound] of bounds.entries()) if (grains >= bound) level = i + 1;
  return POLLEN_LEVELS[level] ?? 'none';
}

export interface PollenReading {
  readonly kind: PollenKind;
  readonly grains: number;
  readonly level: PollenLevel;
}

/** Pollen above "none" on a day, worst first; empty without a forecast. */
export function pollenOn(day: AirDay): PollenReading[] {
  return POLLEN_KINDS.flatMap(kind => {
    const grains = day.pollen[kind];
    if (grains === null) return [];
    const level = pollenLevel(kind, grains);
    return level === 'none' ? [] : [{ kind, grains, level }];
  }).sort(
    (a, b) =>
      POLLEN_LEVELS.indexOf(b.level) - POLLEN_LEVELS.indexOf(a.level) ||
      b.grains - a.grains
  );
}

/** Whether the place has a pollen forecast at all (Europe, in season). */
export const hasPollen = (report: AirReport): boolean =>
  report.daily.some(day =>
    POLLEN_KINDS.some(kind => day.pollen[kind] !== null)
  );
