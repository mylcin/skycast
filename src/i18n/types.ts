import type { WmoCode } from '../core/conditions.ts';
import type { Precipitation } from '../core/changes.ts';
import type { EuropeanAqiLevel, PollenLevel, UsAqiLevel } from '../core/air.ts';
import type { PollenKind } from '../core/models.ts';
import type { MoonPhase } from '../core/moon.ts';

export type Lang = 'en' | 'tr';
export const LANGS: readonly Lang[] = ['en', 'tr'];

export function isLang(value: string): value is Lang {
  return (LANGS as readonly string[]).includes(value);
}

/** Every user-facing string. `en.ts` and `tr.ts` must both satisfy it. */
export interface Messages {
  readonly lang: Lang;
  /** BCP 47 tag for Intl (country names, plural rules). */
  readonly locale: string;
  readonly decimalSeparator: string;
  /** "68%" in English, "%68" in Turkish. */
  percent(value: string): string;

  /** Sunday first, like Date#getUTCDay. */
  readonly weekdays: readonly string[];
  readonly months: readonly string[];
  readonly today: string;
  readonly tomorrow: string;
  /** "Data: " before the first source in the credit line under every view. */
  dataCredit(sources: string): string;

  readonly conditions: Readonly<Record<WmoCode, string>>;
  readonly unknownCondition: string;
  /** Eight points, clockwise from north. */
  readonly compass: readonly string[];
  readonly moonPhases: Readonly<Record<MoonPhase, string>>;
  readonly uv: {
    readonly low: string;
    readonly moderate: string;
    readonly high: string;
    readonly veryHigh: string;
    readonly extreme: string;
  };
  readonly units: {
    readonly kmh: string;
    readonly mph: string;
    readonly mm: string;
    readonly cm: string;
    readonly in: string;
    readonly hPa: string;
    readonly inHg: string;
    /** µg/m³ */
    readonly microgram: string;
    /** grains/m³ */
    readonly grains: string;
  };

  readonly weather: {
    feelsLike(value: string): string;
    readonly humidity: string;
    readonly wind: string;
    gusts(value: string): string;
    readonly uv: string;
    readonly sunrise: string;
    readonly sunset: string;
    readonly polarNight: string;
    readonly midnightSun: string;
    todayRange(low: string, high: string): string;
    /** Today's high against yesterday's: "6° colder than yesterday". */
    warmerThanYesterday(difference: string): string;
    colderThanYesterday(difference: string): string;
    readonly daylight: string;
    /** Length of the day: "9h 16m". */
    duration(hours: number, minutes: number): string;
    /** Daylight gained or lost since yesterday: "+1m 12s", "-36s". */
    durationChange(sign: string, minutes: number, seconds: number): string;
    readonly moon: string;
    /** The lit part of the moon: "16% lit". */
    moonLit(percent: string): string;
    readonly noData: string;
    /** Today's precipitation chance: "rain 80%". */
    chanceOfRain(value: string): string;
    /** The same on a snow day: "snow 80%". */
    chanceOfSnow(value: string): string;
  };

  /** What changes next, one sentence each (see core/changes.ts). */
  readonly changes: {
    /** The subject of the sentences below. */
    readonly precipitation: Readonly<Record<Precipitation, string>>;
    likely(what: string, when: string, probability: string): string;
    easing(what: string, when: string, probability: string): string;
    gusts(speed: string, when: string): string;
    warmer(high: string, difference: string): string;
    colder(high: string, difference: string): string;
    /** A time on the next day: "03:00 tomorrow". */
    tomorrowAt(time: string): string;
    readonly shortestDay: string;
    readonly longestDay: string;
  };

  readonly forecast: {
    title(days: number): string;
    readonly day: string;
    readonly condition: string;
    readonly low: string;
    readonly high: string;
    readonly rain: string;
    /** The chance column when some rows are snow: "Precip.". */
    readonly precip: string;
    readonly precipitation: string;
    readonly wind: string;
    readonly gusts: string;
  };

  readonly hourly: {
    title(hours: number): string;
    readonly day: string;
    readonly time: string;
    readonly temperature: string;
    readonly rain: string;
    /** The chance column when some rows are snow: "Precip.". */
    readonly precip: string;
    readonly condition: string;
    readonly wind: string;
    rainPeak(value: string): string;
    readonly dry: string;
  };

  readonly compare: {
    readonly place: string;
    readonly now: string;
    readonly feelsLike: string;
    readonly condition: string;
    readonly wind: string;
    readonly humidity: string;
    readonly today: string;
  };

  readonly notes: {
    readonly umbrellaNow: string;
    umbrellaFrom(time: string): string;
    sunscreen(uvIndex: string): string;
    jacket(feelsLike: string): string;
    /** `day` is "Today" or "Tomorrow", already capitalised. */
    frost(day: string, low: string): string;
    ice(day: string): string;
    heat(day: string, high: string): string;
    dust(value: string): string;
    readonly unofficial: string;
    officialWarnings(url: string): string;
  };

  readonly air: {
    readonly title: string;
    /** The label of the line in `now`: "Air quality", not a bare "Air". */
    readonly label: string;
    readonly europeanAqiLevels: Readonly<Record<EuropeanAqiLevel, string>>;
    readonly usAqiLevels: Readonly<Record<UsAqiLevel, string>>;
    europeanAqi(value: string): string;
    usAqi(value: string): string;
    /**
     * The day's worst hour still ahead: "peak EAQI 84 at 18:00", or
     * "peak EAQI 84" where the time doesn't fit.
     */
    peak(index: string, time?: string): string;
    readonly pm25: string;
    readonly pm10: string;
    readonly ozone: string;
    readonly nitrogenDioxide: string;
    readonly dust: string;
    readonly pollen: string;
    readonly pollenKinds: Readonly<Record<PollenKind, string>>;
    readonly pollenLevels: Readonly<Record<PollenLevel, string>>;
    /** "grass pollen moderate", with the kind already in lower case. */
    pollenLine(kind: string, level: string): string;
    readonly noPollen: string;
    /** Pollen is forecast here, but none of it is in the air. */
    readonly pollenNone: string;
    readonly noData: string;
    /** No index for this hour, while the coming hours have one. */
    readonly noReading: string;
  };

  /** The `skycast live` panel. */
  readonly live: {
    /** The key hint in the corner. */
    readonly quit: string;
    /** The time of the data shown: "as of 21:30". */
    asOf(time: string): string;
    offline(time: string): string;
    readonly tooSmall: string;
  };

  readonly cli: CliMessages;

  /** Plain-text place for coordinates: "41.01°N, 28.95°E". */
  coordinates(latitude: string, longitude: string): string;
  readonly north: string;
  readonly south: string;
  readonly east: string;
  readonly west: string;
}

/** Help text, prompts, notices and errors of the command line. */
export interface CliMessages {
  readonly description: string;
  /** Commander's section titles, keyed by the English original. */
  readonly headings: Readonly<Record<string, string>>;
  readonly examples: string;
  helpChoices(choices: string): string;
  helpDefault(value: string): string;
  readonly options: {
    readonly help: string;
    readonly helpCommand: string;
    readonly version: string;
    readonly units: string;
    readonly lang: string;
    readonly json: string;
    readonly noColor: string;
    readonly compact: string;
    readonly verbose: string;
    readonly ascii: string;
    readonly noCache: string;
    readonly lat: string;
    readonly lon: string;
    readonly country: string;
    readonly days: string;
    readonly hours: string;
    readonly format: string;
    readonly waybar: string;
    readonly animate: string;
    readonly noAnimate: string;
    readonly noPicture: string;
    readonly simulate: string;
    readonly night: string;
  };
  readonly arguments: {
    readonly city: string;
    readonly cities: string;
    readonly shell: string;
    readonly key: string;
    readonly value: string;
    readonly favorite: string;
  };
  readonly commands: {
    readonly now: string;
    readonly forecast: string;
    readonly hourly: string;
    readonly compare: string;
    readonly air: string;
    readonly live: string;
    readonly mcp: string;
    readonly config: string;
    readonly configList: string;
    readonly configGet: string;
    readonly configSet: string;
    readonly configUnset: string;
    readonly configReset: string;
    readonly configPath: string;
    readonly fav: string;
    readonly favAdd: string;
    readonly favRemove: string;
    readonly favList: string;
    readonly completion: string;
    readonly cache: string;
    readonly cacheInfo: string;
    readonly cacheClear: string;
    readonly cachePath: string;
  };

  readonly fetching: string;
  choosePlace(query: string): string;
  bestGuess(place: string, query: string, example: string): string;
  readonly orUseCountry: string;
  invalidEnvUrl(variable: string, value: string): string;
  staleService(time: string, age: string): string;
  /** Argument names in commander's "missing …" errors. */
  readonly argumentNames: Readonly<Record<string, string>>;
  staleData(time: string, age: string): string;
  minutesAgo(minutes: number): string;
  hoursAgo(hours: number): string;
  daysAgo(days: number): string;
  readonly noCity: string;
  /** No place given or saved, so the time zone's place is shown. */
  placeFromTimeZone(place: string, zone: string): string;
  /** For --verbose: the time zone gave no place to show. */
  noPlaceInTimeZone(zone: string): string;
  readonly latLonPair: string;
  readonly cityOrCoordinates: string;
  invalidLatitude(value: string): string;
  invalidLongitude(value: string): string;
  invalidInteger(value: string, min: number, max: number): string;
  invalidCountry(value: string): string;
  /** A `%` code in --format that skycast doesn't know; `codes` lists them. */
  formatUnknown(code: string, codes: string): string;
  /** A --simulate value that isn't a condition; `conditions` lists them. */
  simulateUnknown(value: string, conditions: string): string;
  readonly liveNeedsTerminal: string;
  readonly formatWithJson: string;
  readonly waybarWithJson: string;
  readonly compareNeedsTwo: string;
  compareTooMany(max: number): string;
  compareFailed(query: string, reason: string): string;
  didYouMean(command: string): string;

  readonly errors: {
    notFound(query: string): string;
    network(host: string): string;
    timeout(host: string): string;
    upstream(status: number, reason: string): string;
    readonly rateLimited: string;
    readonly invalidResponse: string;
    configInvalidJson(path: string): string;
    configInvalidValue(path: string, key: string): string;
    configUnreadable(path: string, code: string): string;
    configNotAFile(path: string): string;
    storage(path: string, reason: string): string;
    notFoundQualified(query: string): string;
    internal(message: string): string;
    readonly verboseHint: string;
    readonly unknownOption: (option: string) => string;
    readonly unknownCommand: (command: string) => string;
    readonly missingArgument: (name: string) => string;
    readonly optionMissingValue: (option: string) => string;
    readonly tooManyArguments: string;
    invalidChoice(value: string, choices: string): string;
    suggestion(options: string): string;
  };

  readonly config: {
    readonly notSet: string;
    readonly automatic: (value: string) => string;
    fromEnv(value: string, variable: string): string;
    saved(key: string, value: string): string;
    cleared(key: string): string;
    reset(favorites: number): string;
    resetBackup(path: string): string;
    invalidValue(key: string, value: string, allowed: string): string;
  };

  readonly favorites: {
    added(place: string): string;
    alreadyAdded(place: string): string;
    removed(place: string): string;
    notFound(ref: string): string;
    ambiguous(ref: string): string;
    readonly empty: string;
  };

  readonly home: {
    readonly empty: string;
  };

  cacheCleared(count: number): string;
  /** The labels of `cache info`. */
  readonly cacheInfo: {
    readonly location: string;
    readonly responses: string;
    readonly none: string;
    readonly newest: string;
    readonly oldest: string;
  };
}
