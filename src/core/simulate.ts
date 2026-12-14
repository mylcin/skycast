import type { WeatherReport } from './models.ts';

/**
 * `--simulate`: a condition shown in place of the real one, for demos,
 * screenshots and trying the animations on a dry day. One WMO code each,
 * so every picture can be shown.
 */
export const SIMULATED = {
  clear: 0,
  'partly-cloudy': 2,
  cloudy: 3,
  fog: 45,
  drizzle: 53,
  rain: 63,
  'heavy-rain': 65,
  'freezing-rain': 66,
  showers: 80,
  snow: 73,
  'heavy-snow': 75,
  'snow-showers': 85,
  thunderstorm: 95,
  hail: 96,
} as const;

export type SimulatedCondition = keyof typeof SIMULATED;

export const SIMULATED_CONDITIONS = Object.keys(
  SIMULATED
) as SimulatedCondition[];

export function isSimulatedCondition(
  value: string
): value is SimulatedCondition {
  return Object.hasOwn(SIMULATED, value);
}

/** The `--simulate` and `--night` flags. */
export interface Simulation {
  readonly simulate?: SimulatedCondition | undefined;
  /** Night instead of day. */
  readonly night?: boolean | undefined;
}

/** The report with the current condition (and time of day) replaced. */
export function simulate(
  report: WeatherReport,
  { simulate: condition, night }: Simulation
): WeatherReport {
  const { current } = report;
  if (!current || (condition === undefined && !night)) return report;
  return {
    ...report,
    current: {
      ...current,
      ...(condition !== undefined && { weatherCode: SIMULATED[condition] }),
      ...(night && { isDay: false }),
    },
  };
}
