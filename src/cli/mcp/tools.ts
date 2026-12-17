import { InvalidArgumentError } from '@commander-js/extra-typings';
import * as z from 'zod';
import { UsageError } from '../../core/errors.ts';
import type { Location, UnitSystem } from '../../core/models.ts';
import type { Lang } from '../../i18n/index.ts';
import { renderAirCompact } from '../../renderers/air.ts';
import { renderCompare } from '../../renderers/compare.ts';
import { renderCurrentCompact } from '../../renderers/current.ts';
import { renderForecast } from '../../renderers/forecast.ts';
import { renderHourly } from '../../renderers/hourly.ts';
import {
  type JsonObject,
  locationJson,
  nowJson,
  reportJson,
} from '../../renderers/json.ts';
import { placeLabel } from '../../renderers/place.ts';
import { airOrNull, airPayload, fetchAir } from '../commands/air.ts';
import {
  comparePlaces,
  compareJson,
  fetchReports,
  MAX_COMPARE,
  NOW_REQUEST,
} from '../commands/weather.ts';
import { locate, type PlaceInput } from '../locate.ts';
import { countryCode } from '../parsers.ts';
import type { Session } from '../session.ts';

/** What a tool call gets from the server. */
export interface ToolContext {
  /** A session for one call, in its units and language, cancelled with it. */
  session(options: {
    readonly units?: UnitSystem | undefined;
    readonly lang?: Lang | undefined;
    readonly signal: AbortSignal;
  }): Session;
  /** The saved default place, for calls that name none. */
  readonly defaultCity: () => Location | undefined;
}

/** The `--json` payload, and the plain-text view for the model to read. */
export interface ToolOutput {
  readonly structured: JsonObject;
  readonly text: string;
}

export interface Tool {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  /** Parses the arguments. */
  readonly input: z.ZodType<Record<string, unknown>>;
  /** The same, as JSON Schema 2020-12 for `tools/list`. */
  readonly inputSchema: JsonObject;
  run(
    args: Record<string, unknown>,
    context: ToolContext,
    signal: AbortSignal
  ): Promise<ToolOutput>;
}

/** What each argument means, for the zod and the JSON Schema alike. */
const TEXT = {
  units:
    'metric (°C, km/h, mm) or imperial (°F, mph, inches). Default: the user’s setting, or their locale.',
  lang: 'Language of descriptions and summaries: English or Turkish. Default: the user’s setting, or their locale.',
  place:
    'Place name in any language. Add the country or region after a comma to be precise: "Paris, France", "Springfield, Illinois". Leave out (with no coordinates) for the user’s default place.',
  latitude: 'Latitude in degrees, with longitude, instead of a place name.',
  longitude: 'Longitude in degrees, with latitude.',
  country:
    'Only look for the place in this country: an ISO 3166-1 code such as "TR".',
  days: 'Days from today, 1–16.',
  hours: 'Hours from now, 1–168.',
  places: 'Place names, as for get_current_weather.',
  query: 'Place name, optionally with the country or region after a comma.',
};

const name = () => z.string().trim().min(1).max(200);

const common = {
  units: z.enum(['metric', 'imperial']).optional().describe(TEXT.units),
  lang: z.enum(['en', 'tr']).optional().describe(TEXT.lang),
};

const where = {
  place: name().optional().describe(TEXT.place),
  latitude: z.number().min(-90).max(90).optional().describe(TEXT.latitude),
  longitude: z.number().min(-180).max(180).optional().describe(TEXT.longitude),
  country: z.string().optional().describe(TEXT.country),
};

/**
 * The same arguments as JSON Schema, for `tools/list`. Written out rather
 * than made with z.toJSONSchema, which would put zod's generator (7 kB) in
 * the entry chunk every status-bar refresh parses; tools.test.ts checks
 * that both agree.
 */
const JSON_NAME = { type: 'string', minLength: 1, maxLength: 200 };
const JSON_COMMON = {
  units: {
    type: 'string',
    enum: ['metric', 'imperial'],
    description: TEXT.units,
  },
  lang: { type: 'string', enum: ['en', 'tr'], description: TEXT.lang },
};
const JSON_WHERE = {
  place: { ...JSON_NAME, description: TEXT.place },
  latitude: {
    type: 'number',
    minimum: -90,
    maximum: 90,
    description: TEXT.latitude,
  },
  longitude: {
    type: 'number',
    minimum: -180,
    maximum: 180,
    description: TEXT.longitude,
  },
  country: { type: 'string', description: TEXT.country },
};
const jsonObject = (
  properties: JsonObject,
  required?: string[]
): JsonObject => ({
  type: 'object',
  properties,
  ...(required && { required }),
});
const JSON_PLACE = jsonObject({ ...JSON_WHERE, ...JSON_COMMON });

const placeSchema = z.object({ ...where, ...common });
type PlaceArgs = z.infer<typeof placeSchema>;

/** The CLI's flags from a call's arguments, with the country checked. */
function placeInput(args: PlaceArgs, session: Session): PlaceInput {
  let country: string | undefined;
  try {
    country = args.country && countryCode(session.t)(args.country);
  } catch (error) {
    if (error instanceof InvalidArgumentError)
      throw new UsageError(error.message);
    throw error;
  }
  return {
    words: args.place ? [args.place] : [],
    lat: args.latitude,
    lon: args.longitude,
    country,
  };
}

/**
 * A tool with typed arguments. Method parameters are bivariant, so it
 * stores as the general Tool; the server parses arguments with `input`
 * before `run` sees them.
 */
function tool<T extends z.ZodType<Record<string, unknown>>>(definition: {
  name: string;
  title: string;
  description: string;
  input: T;
  inputSchema: JsonObject;
  run(
    args: z.infer<T>,
    context: ToolContext,
    signal: AbortSignal
  ): Promise<ToolOutput>;
}): Tool {
  return definition;
}

const sessionFor = (
  args: { units?: UnitSystem | undefined; lang?: Lang | undefined },
  context: ToolContext,
  signal: AbortSignal
): Session => context.session({ units: args.units, lang: args.lang, signal });

export const TOOLS: readonly Tool[] = [
  tool({
    name: 'get_current_weather',
    title: 'Current weather',
    description:
      'Current weather for one place: temperature, feels-like, conditions, wind and gusts, humidity, UV, today’s range, sunrise and sunset, what changes in the next hours, practical tips, unofficial frost/ice/heat/dust advisories, and air quality. Give a place name or coordinates; with neither, the user’s default place.',
    input: placeSchema,
    inputSchema: JSON_PLACE,
    async run(args, context, signal) {
      const session = sessionFor(args, context, signal);
      const location = await locate(
        session,
        placeInput(args, session),
        context.defaultCity
      );
      const [[report], air] = await Promise.all([
        fetchReports(session, [location], NOW_REQUEST),
        airOrNull(session, location),
      ]);
      if (!report) throw new Error('no report');
      return {
        structured: nowJson(report, session.t, air),
        text: renderCurrentCompact(report, session.render).trimEnd(),
      };
    },
  }),
  tool({
    name: 'get_forecast',
    title: 'Daily forecast',
    description:
      'Daily forecast for one place, up to 16 days: highs and lows, conditions, precipitation amount and chance, snowfall, wind and gusts, UV, sunrise and sunset, and the moon.',
    input: placeSchema.extend({
      days: z.number().int().min(1).max(16).default(7).describe(TEXT.days),
    }),
    inputSchema: jsonObject({
      ...JSON_WHERE,
      ...JSON_COMMON,
      days: {
        type: 'integer',
        minimum: 1,
        maximum: 16,
        default: 7,
        description: TEXT.days,
      },
    }),
    async run(args, context, signal) {
      const session = sessionFor(args, context, signal);
      const location = await locate(
        session,
        placeInput(args, session),
        context.defaultCity
      );
      const [report] = await fetchReports(session, [location], {
        current: true,
        days: args.days,
        hours: 0,
      });
      if (!report) throw new Error('no report');
      return {
        structured: reportJson(report, session.t),
        text: renderForecast(report, session.render, {
          compact: true,
        }).trimEnd(),
      };
    },
  }),
  tool({
    name: 'get_hourly_forecast',
    title: 'Hourly forecast',
    description:
      'Hour-by-hour forecast for one place, up to 168 hours from now: temperature, feels-like, precipitation chance and amount, conditions, and wind and gusts.',
    input: placeSchema.extend({
      hours: z.number().int().min(1).max(168).default(24).describe(TEXT.hours),
    }),
    inputSchema: jsonObject({
      ...JSON_WHERE,
      ...JSON_COMMON,
      hours: {
        type: 'integer',
        minimum: 1,
        maximum: 168,
        default: 24,
        description: TEXT.hours,
      },
    }),
    async run(args, context, signal) {
      const session = sessionFor(args, context, signal);
      const location = await locate(
        session,
        placeInput(args, session),
        context.defaultCity
      );
      const [report] = await fetchReports(session, [location], {
        current: true,
        days: 1,
        hours: args.hours,
      });
      if (!report) throw new Error('no report');
      return {
        structured: reportJson(report, session.t),
        text: renderHourly(report, session.render, {
          compact: true,
        }).trimEnd(),
      };
    },
  }),
  tool({
    name: 'compare_weather',
    title: 'Compare places',
    description: `Current weather and today’s range for 2 to ${MAX_COMPARE} places side by side, fetched in one request. A place that can’t be found gets an error in its own result; the others still come back.`,
    input: z.object({
      places: z.array(name()).min(2).max(MAX_COMPARE).describe(TEXT.places),
      ...common,
    }),
    inputSchema: jsonObject(
      {
        places: {
          type: 'array',
          items: JSON_NAME,
          minItems: 2,
          maxItems: MAX_COMPARE,
          description: TEXT.places,
        },
        ...JSON_COMMON,
      },
      ['places']
    ),
    async run(args, context, signal) {
      const session = sessionFor(args, context, signal);
      const comparison = await comparePlaces(session, args.places);
      const failures = comparison.outcomes.flatMap(outcome =>
        outcome.failure
          ? [
              session.t.cli.compareFailed(
                outcome.query,
                outcome.failure.message
              ),
            ]
          : []
      );
      return {
        structured: compareJson(comparison, session),
        text: [
          renderCompare(comparison.reports, session.render, {
            compact: true,
          }).trimEnd(),
          ...failures,
        ].join('\n'),
      };
    },
  }),
  tool({
    name: 'get_air_quality',
    title: 'Air quality and pollen',
    description:
      'Air quality for one place: the European and US AQI now, the worst hour still ahead today and tomorrow’s worst (each with its time), PM2.5, PM10, NO₂, ozone and dust, and pollen by kind (Europe only, in season). Data from CAMS (Copernicus) via Open-Meteo.',
    input: placeSchema,
    inputSchema: JSON_PLACE,
    async run(args, context, signal) {
      const session = sessionFor(args, context, signal);
      const location = await locate(
        session,
        placeInput(args, session),
        context.defaultCity
      );
      const report = await fetchAir(session, location);
      return {
        structured: airPayload(report, session),
        text: renderAirCompact(
          report,
          session.units,
          session.render,
          session.now()
        ).trimEnd(),
      };
    },
  }),
  tool({
    name: 'search_places',
    title: 'Search places',
    description:
      'Find places by name, best match first, with coordinates, region, country and time zone. Use it when a name could mean several places (Paris, Springfield) to pick one, then pass its coordinates to the other tools.',
    input: z.object({
      query: name().describe(TEXT.query),
      country: where.country,
      lang: common.lang,
    }),
    inputSchema: jsonObject(
      {
        query: { ...JSON_NAME, description: TEXT.query },
        country: JSON_WHERE.country,
        lang: JSON_COMMON.lang,
      },
      ['query']
    ),
    async run(args, context, signal) {
      const session = sessionFor(args, context, signal);
      const { country } = placeInput({ country: args.country }, session);
      const resolution = await session.services.locations.resolve(args.query, {
        language: session.lang,
        ...(country && { countryCode: country }),
        signal,
      });
      const places = [resolution.location, ...resolution.alternatives];
      return {
        structured: {
          query: args.query,
          ambiguous: resolution.how === 'best',
          places: places.map(locationJson),
        },
        text: places
          .map(place => placeLabel(place, session.t, session.render.symbols))
          .join('\n'),
      };
    },
  }),
];

/** A tool as `tools/list` describes it. */
export function describeTool(definition: Tool): JsonObject {
  return {
    name: definition.name,
    title: definition.title,
    description: definition.description,
    inputSchema: definition.inputSchema,
    annotations: {
      title: definition.title,
      readOnlyHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
  };
}
