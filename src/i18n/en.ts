import type { Messages } from './types.ts';

export const en: Messages = {
  lang: 'en',
  locale: 'en',
  decimalSeparator: '.',
  percent: value => `${value}%`,

  weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  months: [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ],
  today: 'Today',
  tomorrow: 'Tomorrow',
  dataCredit: sources => `Data: ${sources}`,

  conditions: {
    0: 'Clear',
    1: 'Mostly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Fog',
    48: 'Freezing fog',
    51: 'Light drizzle',
    53: 'Drizzle',
    55: 'Heavy drizzle',
    56: 'Light freezing drizzle',
    57: 'Freezing drizzle',
    61: 'Light rain',
    63: 'Rain',
    65: 'Heavy rain',
    66: 'Light freezing rain',
    67: 'Freezing rain',
    71: 'Light snow',
    73: 'Snow',
    75: 'Heavy snow',
    77: 'Snow grains',
    80: 'Light showers',
    81: 'Showers',
    82: 'Heavy showers',
    85: 'Light snow showers',
    86: 'Snow showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with hail',
    99: 'Thunderstorm with heavy hail',
  },
  unknownCondition: 'Unknown',
  compass: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
  moonPhases: {
    new: 'New moon',
    'waxing-crescent': 'Waxing crescent',
    'first-quarter': 'First quarter',
    'waxing-gibbous': 'Waxing gibbous',
    full: 'Full moon',
    'waning-gibbous': 'Waning gibbous',
    'last-quarter': 'Last quarter',
    'waning-crescent': 'Waning crescent',
  },
  uv: {
    low: 'low',
    moderate: 'moderate',
    high: 'high',
    veryHigh: 'very high',
    extreme: 'extreme',
  },
  units: {
    kmh: 'km/h',
    mph: 'mph',
    mm: 'mm',
    cm: 'cm',
    in: 'in',
    hPa: 'hPa',
    inHg: 'inHg',
    microgram: 'µg/m³',
    grains: 'grains/m³',
  },

  weather: {
    feelsLike: value => `feels like ${value}`,
    humidity: 'Humidity',
    wind: 'Wind',
    gusts: value => `gusts ${value}`,
    uv: 'UV',
    sunrise: 'Sunrise',
    sunset: 'Sunset',
    polarNight: 'Polar night',
    midnightSun: 'Midnight sun',
    todayRange: (low, high) => `Today ${low} to ${high}`,
    warmerThanYesterday: difference => `${difference} warmer than yesterday`,
    colderThanYesterday: difference => `${difference} colder than yesterday`,
    daylight: 'Daylight',
    duration: (hours, minutes) =>
      hours === 0 ? `${minutes}m` : `${hours}h ${minutes}m`,
    durationChange: (sign, minutes, seconds) =>
      minutes === 0 ? `${sign}${seconds}s` : `${sign}${minutes}m ${seconds}s`,
    moon: 'Moon',
    moonLit: percent => `${percent} lit`,
    chanceOfRain: value => `rain ${value}`,
    chanceOfSnow: value => `snow ${value}`,
    noData: 'No data for this period yet.',
  },

  changes: {
    precipitation: {
      rain: 'Rain',
      snow: 'Snow',
      storm: 'Thunderstorms',
      freezing: 'Freezing rain',
    },
    likely: (what, when, probability) =>
      `${what} likely from ${when} (${probability})`,
    easing: (what, when, probability) =>
      `${what} easing from ${when} (then ${probability})`,
    gusts: (speed, when) => `Gusts up to ${speed} from ${when}`,
    warmer: (high, difference) => `Warmer tomorrow: ${high} (${difference})`,
    colder: (high, difference) => `Colder tomorrow: ${high} (${difference})`,
    tomorrowAt: time => `${time} tomorrow`,
    shortestDay: 'Shortest day of the year: days get longer from tomorrow',
    longestDay: 'Longest day of the year: days get shorter from tomorrow',
  },

  forecast: {
    title: days => (days === 1 ? 'Today' : `${days}-day forecast`),
    day: 'Day',
    condition: 'Condition',
    low: 'Low',
    high: 'High',
    rain: 'Rain',
    precip: 'Precip.',
    precipitation: 'Amount',
    wind: 'Wind',
    gusts: 'Gusts',
  },

  hourly: {
    title: hours => (hours === 1 ? 'Next hour' : `Next ${hours} hours`),
    day: 'Day',
    time: 'Time',
    temperature: 'Temp',
    rain: 'Rain',
    precip: 'Precip.',
    condition: 'Condition',
    wind: 'Wind',
    rainPeak: value => `peak ${value}`,
    dry: 'dry',
  },

  compare: {
    place: 'Place',
    now: 'Now',
    feelsLike: 'Feels',
    condition: 'Condition',
    wind: 'Wind',
    humidity: 'Humidity',
    today: 'Today',
  },

  notes: {
    umbrellaNow: 'Take an umbrella.',
    umbrellaFrom: time => `Take an umbrella if you are out after ${time}.`,
    sunscreen: uv => `Use sunscreen: UV reaches ${uv} today.`,
    jacket: value => `Wear a jacket: it feels like ${value}.`,
    frost: (day, low) => `${day}: frost likely, low ${low}`,
    ice: day => `${day}: icy roads possible`,
    heat: (day, high) => `${day}: extremely hot, high ${high}`,
    dust: value => `Desert dust in the air: ${value}`,
    unofficial: 'not an official warning',
    officialWarnings: url => `Official warnings: ${url}`,
  },

  air: {
    title: 'Air quality',
    label: 'Air quality',
    europeanAqiLevels: {
      good: 'Good',
      fair: 'Fair',
      moderate: 'Moderate',
      poor: 'Poor',
      'very-poor': 'Very poor',
      'extremely-poor': 'Extremely poor',
    },
    usAqiLevels: {
      good: 'Good',
      moderate: 'Moderate',
      sensitive: 'Unhealthy for sensitive groups',
      unhealthy: 'Unhealthy',
      'very-unhealthy': 'Very unhealthy',
      hazardous: 'Hazardous',
    },
    europeanAqi: value => `EAQI ${value}`,
    usAqi: value => `US AQI ${value}`,
    peak: (index, time) => `peak ${index}${time ? ` at ${time}` : ''}`,
    pm25: 'PM2.5',
    pm10: 'PM10',
    ozone: 'Ozone',
    nitrogenDioxide: 'NO₂',
    dust: 'Dust',
    pollen: 'Pollen',
    pollenKinds: {
      alder: 'Alder',
      birch: 'Birch',
      grass: 'Grass',
      mugwort: 'Mugwort',
      olive: 'Olive',
      ragweed: 'Ragweed',
    },
    pollenLevels: {
      none: 'none',
      low: 'low',
      moderate: 'moderate',
      high: 'high',
      'very-high': 'very high',
    },
    pollenLine: (kind, level) => `${kind} pollen ${level}`,
    noPollen:
      'No pollen forecast here: CAMS forecasts pollen for Europe only, in season.',
    pollenNone: 'No pollen in the air.',
    noData: 'No air-quality data for this place.',
    noReading: 'No reading for this hour yet.',
  },

  live: {
    quit: 'q quit',
    asOf: time => `as of ${time}`,
    offline: time => `offline · data from ${time}`,
    tooSmall: 'Make the window bigger.',
  },

  cli: {
    description:
      'Weather for your terminal, status bar and AI assistant: a sky drawn from the readings, forecasts, air quality and side-by-side comparisons. No API key needed.',
    headings: {
      'Usage:': 'Usage:',
      'Arguments:': 'Arguments:',
      'Options:': 'Options:',
      'Global Options:': 'Global Options:',
      'Commands:': 'Commands:',
    },
    examples: 'Examples:',
    helpChoices: choices => `one of: ${choices}`,
    helpDefault: value => `default: ${value}`,
    options: {
      help: 'show help',
      helpCommand: 'show help for a command',
      version: 'show the version',
      units: 'unit system',
      lang: 'language',
      json: 'print JSON, for scripts',
      noColor: 'plain text without colours',
      compact: 'shorter output',
      verbose: 'explain what happens, on stderr',
      ascii: 'ASCII only, no Unicode symbols',
      noCache: 'always fetch fresh data',
      lat: 'latitude, instead of a city',
      lon: 'longitude, instead of a city',
      country: 'only places in this country (ISO code, e.g. TR)',
      days: 'number of days, 1–16',
      hours: 'number of hours, 1–168',
      format:
        'one line for status bars: wttr.in’s % codes (%c %t %w …) or its presets 1–4',
      waybar:
        'JSON for a Waybar custom module: the --format line, a tooltip and CSS classes',
      animate:
        'animate the picture, whatever the weather or the setting (terminals only)',
      noAnimate: 'don’t animate, whatever the setting says',
      noPicture: 'only the readings, without the picture',
      simulate: 'show this condition instead of the real one, for demos',
      night: 'show it as if it were night',
    },
    arguments: {
      city: 'place name; add the country to be precise: "Paris, France"',
      cities: 'two or more places; quote names with spaces',
      shell: 'bash, zsh or fish',
      key: 'city, units, lang, animation, theme or picture',
      value: 'the new value',
      favorite: 'name or number from "fav list"',
    },
    commands: {
      now: 'current weather',
      forecast: 'daily forecast',
      hourly: 'hour-by-hour forecast with charts',
      compare: 'compare places side by side',
      air: 'air quality and pollen',
      live: 'full-screen animated weather; q quits',
      mcp: 'serve weather tools to AI assistants (Model Context Protocol, stdio)',
      config: 'show or change settings',
      configList: 'show all settings',
      configGet: 'show one setting',
      configSet: 'change a setting',
      configUnset: 'go back to the default for a setting',
      configReset: 'go back to the defaults for everything',
      configPath: 'show where settings are stored',
      fav: 'manage favourite places',
      favAdd: 'add a favourite',
      favRemove: 'remove a favourite',
      favList: 'list favourites',
      completion: 'print a shell completion script',
      cache: 'manage cached responses',
      cacheInfo: 'show how many responses are cached, and how old they are',
      cacheClear: 'delete cached responses',
      cachePath: 'show where cached responses are stored',
    },

    fetching: 'Fetching the weather…',
    choosePlace: query => `Which “${query}”?`,
    bestGuess: (place, query, example) =>
      `Showing ${place}. Other places are called “${query}” too: add a country or region, like “${example}”.`,
    orUseCountry: 'Or use --country.',
    invalidEnvUrl: (variable, value) =>
      `${variable} must be a full http(s) URL without a password, not “${value}”.`,
    staleService: (time, age) =>
      `The weather service is not answering: showing data from ${time} (${age}).`,
    argumentNames: {
      command: 'a command',
      place: 'a place',
      places: 'the places',
      shell: 'the shell',
      key: 'the setting',
      value: 'the value',
      favorite: 'the favourite',
    },
    staleData: (time, age) => `Offline: showing data from ${time} (${age}).`,
    minutesAgo: minutes =>
      minutes === 1 ? '1 minute ago' : `${minutes} minutes ago`,
    hoursAgo: hours => (hours === 1 ? '1 hour ago' : `${hours} hours ago`),
    daysAgo: days => (days === 1 ? '1 day ago' : `${days} days ago`),
    noCity:
      'Which place? Try “skycast now Istanbul”, or set a default with “skycast config set city Istanbul”.',
    placeFromTimeZone: (place, zone) =>
      `No place given: showing ${place}, from your time zone (${zone}). Set yours with “skycast config set city <place>”.`,
    noPlaceInTimeZone: zone => `no place to show for the time zone ${zone}`,
    latLonPair: '--lat and --lon go together.',
    cityOrCoordinates: 'Give either a place name or --lat/--lon, not both.',
    invalidLatitude: value =>
      `“${value}” is not a latitude between -90 and 90.`,
    invalidLongitude: value =>
      `“${value}” is not a longitude between -180 and 180.`,
    invalidInteger: (value, min, max) =>
      `“${value}” is not a whole number from ${min} to ${max}.`,
    invalidCountry: value =>
      `“${value}” is not a two-letter country code (TR, DE, US…).`,
    formatUnknown: (code, codes) =>
      `“%${code}” is not a format code. Codes: ${codes}; %% is a percent sign.`,
    simulateUnknown: (value, conditions) =>
      `“${value}” is not a condition to simulate. Conditions: ${conditions}.`,
    liveNeedsTerminal:
      'skycast live needs a terminal: run it without a pipe or redirect.',
    formatWithJson: '--format and --json can’t be used together.',
    waybarWithJson: '--waybar and --json can’t be used together.',
    compareNeedsTwo: 'Compare needs at least two places.',
    compareTooMany: max => `Compare up to ${max} places at a time.`,
    compareFailed: (query, reason) => `${query}: ${reason}`,
    didYouMean: command => `Did you mean “skycast ${command}”?`,

    errors: {
      notFound: query =>
        `No place called “${query}”. Check the spelling, or add the country: “${query}, TR”.`,
      network: host =>
        `Could not reach ${host}. Check your connection; recent results are kept for offline use.`,
      timeout: host => `${host} did not answer in time. Try again in a moment.`,
      upstream: (status, reason) =>
        `The weather service returned an error (${status}): ${reason}`,
      rateLimited:
        'Too many requests to the weather service. Wait a minute and try again.',
      invalidResponse:
        'The weather service sent an answer skycast does not understand. Try again later.',
      configInvalidJson: path =>
        `The settings file ${path} is not valid JSON. Fix it, or run “skycast config reset”: the old file is kept as a backup.`,
      configInvalidValue: (path, key) =>
        `The setting “${key}” in ${path} is not valid. Change it with “skycast config set”, or run “skycast config reset”; favourites are kept.`,
      configUnreadable: (path, code) =>
        `skycast cannot read ${path} (${code}). Check the file's permissions.`,
      configNotAFile: path =>
        `${path} should be a file, but it is a folder. Move it out of the way.`,
      storage: (path, reason) =>
        `skycast could not write ${path} (${reason}). Check that the folder exists and is writable.`,
      notFoundQualified: query =>
        `No place called “${query}”. Check the spelling.`,
      internal: message => `Something went wrong: ${message}`,
      verboseHint:
        'Run it again with --verbose for details, and report it at https://github.com/mylcin/skycast/issues',
      unknownOption: option => `unknown option ${option}`,
      unknownCommand: command => `unknown command “${command}”`,
      missingArgument: name => `missing ${name}`,
      optionMissingValue: option => `${option} needs a value`,
      tooManyArguments: 'too many arguments',
      invalidChoice: (value, choices) => `“${value}” is not one of: ${choices}`,
      suggestion: options => `Did you mean ${options}?`,
    },

    config: {
      notSet: 'not set',
      automatic: value => `${value} (automatic)`,
      fromEnv: (value, variable) => `${value} (from ${variable})`,
      saved: (key, value) => `${key} set to ${value}.`,
      cleared: key => `${key} is back to its default.`,
      reset: favorites =>
        favorites === 0
          ? 'Settings are back to their defaults.'
          : `Settings are back to their defaults; ${favorites === 1 ? '1 favourite was' : `${favorites} favourites were`} kept.`,
      resetBackup: path =>
        `Settings are back to their defaults. The old file is at ${path}.`,
      invalidValue: (key, value, allowed) =>
        `“${value}” is not a valid ${key}. Use one of: ${allowed}.`,
    },

    favorites: {
      added: place => `Added ${place} to favourites.`,
      alreadyAdded: place => `${place} is already a favourite.`,
      removed: place => `Removed ${place} from favourites.`,
      notFound: ref => `No favourite matches “${ref}”. See “skycast fav list”.`,
      ambiguous: ref =>
        `More than one favourite matches “${ref}”. Remove it by its number from “skycast fav list”.`,
      empty: 'No favourites yet. Add one with “skycast fav add Istanbul”.',
    },

    home: {
      empty:
        'Set a default place with “skycast config set city Istanbul” or add favourites with “skycast fav add Paris”; then plain “skycast” shows them.',
    },

    cacheCleared: count =>
      count === 1
        ? 'Removed 1 cached response.'
        : `Removed ${count} cached responses.`,
    cacheInfo: {
      location: 'Location',
      responses: 'Responses',
      none: 'none',
      newest: 'Newest',
      oldest: 'Oldest',
    },
  },

  coordinates: (latitude, longitude) => `${latitude}, ${longitude}`,
  north: 'N',
  south: 'S',
  east: 'E',
  west: 'W',
};
