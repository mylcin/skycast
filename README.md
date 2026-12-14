# skycast

Weather in your terminal: ASCII art, colour-coded temperatures, daily and
hourly forecasts, and side-by-side city comparisons. Any place on Earth, no
API key.

[![CI](https://github.com/mylcin/skycast/actions/workflows/ci.yml/badge.svg)](https://github.com/mylcin/skycast/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/skycast)](https://www.npmjs.com/package/skycast)
[![Node](https://img.shields.io/node/v/skycast)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

<p align="center">
  <img src="docs/now.svg" alt="skycast now Istanbul: an ASCII cloud next to the current temperature, wind, humidity, today's range and sun times" width="740">
</p>

## Features

- **Any place on Earth.** Cities, towns and villages in any language, with
  "City, Country" or "City, Region" to be precise. When a name is ambiguous
  (Paris, London, Springfield) you pick from a list.
- **Now, daily and hourly.** An ASCII picture of the sky, temperatures on a
  colour scale, wind arrows, UV, sunrise and sunset. Up to 16 days and 168
  hours, with range bars and sparklines.
- **What changes next.** `now` adds one line when the next 12 hours or
  tomorrow bring a change: rain or snow starting or easing, strong gusts, a
  much warmer or colder day. Fixed thresholds, and the forecast's own
  probability, so it never sounds surer than the data.
- **Tips and unofficial advisories.** `now` ends with one practical tip
  (an umbrella, sunscreen, a jacket) and notes on frost, ice, extreme heat
  or desert dust today and tomorrow, each marked as not an official
  warning; places in Turkey get a link to MGM's official warnings.
- **Air quality and pollen.** `now` adds a line with the air-quality band
  and the day's worst pollen; `skycast air` shows the index, pollutants,
  today and tomorrow, and pollen by kind. The classes come from the EEA,
  the US EPA and MeteoSwiss, listed in [docs/thresholds.md](docs/thresholds.md).
- **Moving weather.** `now --animate` plays the picture for a couple of
  seconds (rain leaning with the wind, drifting snow and fog, lightning,
  twinkling stars) and then leaves the ordinary report. `skycast live`
  fills the terminal with the sky and the readings until you press `q`.
  Both are opt-in, and only ever run in a terminal.
- **For AI assistants.** `skycast mcp` is a Model Context Protocol server
  with six read-only tools (current weather, daily and hourly forecasts,
  comparisons, air quality, place search) for Claude, Cursor, VS Code and
  others. See [docs/mcp.md](docs/mcp.md).
- **Compare places.** One row per place, all fetched in a single request.
- **Made for terminals and scripts.** Adapts to narrow windows, turns colour
  off for pipes and `NO_COLOR`, prints versioned JSON with `--json`, returns
  meaningful exit codes, and completes in bash, zsh and fish.
- **Status bars.** `now --format` prints one line with wttr.in's `%` codes
  and presets, so a tmux or Waybar line moves over unchanged. It answers
  from the cache at once and refreshes it in the background.
- **Remembers you.** A default place, favourites, units and language. Plain
  `skycast` shows your places.
- **Keeps working offline, briefly.** Answers are cached for 10 minutes and
  shown with a notice for up to a day when the network is down.
- **English and Turkish.** Everything, from weather descriptions to error
  messages and help.

## Install

```sh
npm install --global skycast
```

Or try it without installing:

```sh
npx skycast Istanbul
```

skycast needs Node.js 22.13 or later.

## Usage

### Current weather

```sh
skycast now Istanbul
skycast Istanbul                # the same: a place on its own means "now"
skycast now "Paris, France"
skycast now --lat 41.01 --lon 28.95
```

### Daily forecast

```sh
skycast forecast Istanbul --days 7
```

<img src="docs/forecast.svg" alt="A seven-day table with conditions, low and high temperatures joined by a coloured range bar, rain chance, amount and wind" width="740">

### Hourly forecast

```sh
skycast hourly Istanbul --hours 24
skycast hourly Istanbul --compact   # the charts without the table
```

<img src="docs/hourly.svg" alt="Temperature and rain-chance sparklines for the next 24 hours with an hour axis" width="740">

### Compare places

```sh
skycast compare Istanbul "Paris, France" "New York"
```

<img src="docs/compare.svg" alt="One row per place with the temperature, feels-like, condition, wind, humidity and today's range" width="740">

### Air quality

```sh
skycast air Istanbul
```

```text
Istanbul, Türkiye
41.01°N, 28.95°E · Mon 14 Dec 08:00 · Air quality

Moderate
EAQI 52 · US AQI 119 Unhealthy for sensitive groups
PM2.5 32.0 µg/m³ · PM10 45.6 µg/m³ · NO₂ 46.7 µg/m³ · Ozone 10.0 µg/m³
Dust 0.0 µg/m³

Today     Extremely poor · peak EAQI 122
Tomorrow  Extremely poor · peak EAQI 116

Pollen  Today     Tomorrow
Birch   high      very high
Grass   moderate  moderate
```

The European index comes first, the US one with `--units imperial`.
Pollen is forecast for Europe only, in season. `now` asks for air quality
alongside the forecast and leaves the line out if that request fails
(`--verbose` says why); `--format` and `--compact` don't ask for it.

### Animation

```sh
skycast now Istanbul --animate      # once
skycast config set animation on     # every time `now` runs in a terminal
skycast live Istanbul               # full screen; q, Esc or Ctrl+C quits
```

The animated view prints the whole static report first and redraws only
the picture, in place, then stops on the still picture, so what stays on
screen is the same as without it. It never runs in a pipe, in CI, with
`TERM=dumb`, or with `--json`, `--compact`, `--format` or `--waybar`, and
skips itself when the report is taller than the window. `--no-animate` or
`SKYCAST_ANIMATION=0` turns it off for one run.

`skycast live` draws on the terminal's alternate screen, so your shell
comes back as it was. It follows the window when you resize it and fetches
the readings again every 10 minutes through the cache. The cursor, the
screen and the keyboard mode are restored on every way out, Ctrl+C twice
included.

To see a condition that isn't in the sky today, for a demo or a
screenshot, both take `--simulate <condition>` (`rain`, `snow`,
`thunderstorm`, `fog`… `--help` lists them) and `--night`. The readings
stay real; only the condition changes.

### AI assistants (MCP)

```sh
claude mcp add skycast -- npx -y skycast mcp
```

`skycast mcp` serves the weather to assistants over the Model Context
Protocol: current conditions, forecasts, comparisons, air quality and
place search, each returning a short summary and the same JSON as
`--json`. [docs/mcp.md](docs/mcp.md) has the setup for Claude Desktop,
Cursor and VS Code, and the tools.

### In Turkish

```sh
skycast now İstanbul --lang tr
```

<img src="docs/now-tr.svg" alt="The same current-weather view with Turkish labels" width="740">

### Commands

| Command                                               | What it does                                                       |
| ----------------------------------------------------- | ------------------------------------------------------------------ |
| `skycast [place]`                                     | Current weather; with no place, your default place and favourites  |
| `skycast now [place]`                                 | Current conditions with an ASCII picture; one line with `--format` |
| `skycast forecast [place] --days <1-16>`              | Daily forecast, 7 days by default                                  |
| `skycast hourly [place] --hours <1-168>`              | Hourly forecast with sparklines, 24 hours by default               |
| `skycast compare <place> <place>…`                    | Up to 10 places side by side                                       |
| `skycast air [place]`                                 | Air quality now, today and tomorrow, and pollen                    |
| `skycast live [place]`                                | Full-screen animated weather until you press `q`                   |
| `skycast mcp`                                         | Weather tools for AI assistants, over MCP on stdio                 |
| `skycast config [list\|get\|set\|unset\|reset\|path]` | Default place, units, language and animation                       |
| `skycast fav [add\|remove\|list]`                     | Favourite places                                                   |
| `skycast cache [clear\|path]`                         | Cached answers                                                     |
| `skycast completion <bash\|zsh\|fish>`                | Shell completion script                                            |

Every command has `--help` with examples.

### Places

- Add the country or region after a comma: `"Paris, France"`,
  `"Springfield, Illinois"`, `"Perth, UK"`. Country codes work too.
- Or narrow the search with `--country TR` (also on `fav add` and
  `config set city`), or skip it with `--lat` and `--lon`.
- An ambiguous name opens a picker when you are at a terminal. In scripts
  and pipes skycast takes the most likely place and says so on stderr.
- A country on its own means its capital when the capital shares the name
  (Mexico, Panama, Kuwait).

### Global options

| Option                           | Effect                                                      |
| -------------------------------- | ----------------------------------------------------------- |
| `-u, --units <metric\|imperial>` | Unit system                                                 |
| `-l, --lang <en\|tr>`            | Language                                                    |
| `--json`                         | JSON on stdout, for scripts                                 |
| `-c, --compact`                  | Shorter output: one line per place, tables without headings |
| `--no-color`                     | No colour; `NO_COLOR=1` does the same                       |
| `--ascii`                        | ASCII only, for terminals without Unicode                   |
| `--no-cache`                     | Always fetch fresh data                                     |
| `--verbose`                      | Requests, timings and cache hits on stderr                  |

## Settings

```sh
skycast config set city Istanbul
skycast config set units imperial
skycast config set lang tr
skycast config set animation on
skycast fav add "Paris, France"
skycast fav add Tokyo

skycast            # your default place in full, then favourites side by side
skycast config     # what is set, and what is automatic
```

`config reset` clears the settings and keeps your favourites. A settings
file that is no longer valid JSON is kept as `config.json.bak`. Changes are
written atomically under a lock, so two skycast processes can't overwrite
each other.

A setting is picked in this order: the flag, then an environment variable,
then the saved value, then an automatic default. Language follows your
system locale. Imperial units are the default only when both the locale
and the time zone are American, because many people elsewhere keep an
`en_US` locale.

| Where        | Settings                        | Cache                          |
| ------------ | ------------------------------- | ------------------------------ |
| Linux, macOS | `~/.config/skycast/config.json` | `~/.cache/skycast`             |
| Windows      | `%APPDATA%\skycast\config.json` | `%LOCALAPPDATA%\skycast\cache` |
| `XDG_*` set  | `$XDG_CONFIG_HOME/skycast`      | `$XDG_CACHE_HOME/skycast`      |

| Variable                                                                   | Effect                                            |
| -------------------------------------------------------------------------- | ------------------------------------------------- |
| `SKYCAST_LANG`, `SKYCAST_UNITS`                                            | Language and units, below the flags               |
| `SKYCAST_ANIMATION`                                                        | `1` or `0`: animation on or off, below the flags  |
| `SKYCAST_CONFIG_DIR`, `SKYCAST_CACHE_DIR`                                  | Where settings and cache live                     |
| `SKYCAST_FORECAST_URL`, `SKYCAST_GEOCODING_URL`, `SKYCAST_AIR_QUALITY_URL` | Another Open-Meteo server, e.g. a self-hosted one |
| `NO_COLOR`, `FORCE_COLOR`                                                  | Turn colour off, or force it on for pipes         |
| `COLUMNS`                                                                  | Layout width                                      |

## Scripting

### JSON

`--json` prints one JSON document on stdout and nothing else. `now`,
`forecast` and `hourly` print a report with `location`, `units`, `current`,
`daily`, `hourly`, `meta` and `attribution`.

<details>
<summary>Full output of <code>skycast now Istanbul --json</code></summary>

```json
{
  "schemaVersion": 1,
  "location": {
    "name": "Istanbul",
    "region": "Istanbul",
    "country": "Republic of Türkiye",
    "countryCode": "TR",
    "latitude": 41.01384,
    "longitude": 28.94966,
    "timezone": "Europe/Istanbul"
  },
  "units": {
    "system": "metric",
    "temperature": "°C",
    "speed": "km/h",
    "precipitation": "mm",
    "pressure": "hPa"
  },
  "current": {
    "time": "2026-09-27T00:30",
    "temperature": 19.4,
    "feelsLike": 18.6,
    "humidity": 78,
    "windSpeed": 17.7,
    "windGusts": 31.3,
    "windDirection": 39,
    "weatherCode": 3,
    "condition": "cloudy",
    "description": "Overcast",
    "isDay": false,
    "uvIndex": 0,
    "precipitation": 0,
    "pressure": 1018.4,
    "cloudCover": 100
  },
  "daily": [
    {
      "date": "2026-09-27",
      "weatherCode": 80,
      "condition": "rain",
      "description": "Light showers",
      "temperatureMin": 17.7,
      "temperatureMax": 19.7,
      "precipitationSum": 4.4,
      "precipitationProbability": 68,
      "windSpeedMax": 22.7,
      "windDirection": 27,
      "uvIndexMax": 3.45,
      "sunrise": "2026-09-27T06:56",
      "sunset": "2026-09-27T18:53"
    }
  ],
  "hourly": [],
  "meta": {
    "fetchedAt": "2026-09-26T21:30:00.000Z",
    "cached": false,
    "stale": false
  },
  "attribution": [
    {
      "text": "Weather data by Open-Meteo.com",
      "url": "https://open-meteo.com/",
      "license": "CC BY 4.0"
    },
    {
      "text": "Location data based on GeoNames.org",
      "url": "https://www.geonames.org/",
      "license": "CC BY 4.0"
    }
  ],
  "changes": []
}
```

</details>

- Numbers are in the units named in `units`.
- Times are the place's local time, without an offset.
- `weatherCode` is the WMO code, `condition` a stable group
  (`clear`, `rain`, `thunderstorm`…), and `description` is in `--lang`.
- `compare` prints `results`, one per place: `ok: true` with a `report`, or
  `ok: false` with an `error`. Plain `skycast` prints `city` and `favorites`.
- `config` prints each setting's `value` and its `source` (`saved`, `env`
  or `automatic`), and `fav list` prints the saved places. Commands that
  change something (`config set`, `fav add`, `cache clear`…) print what
  changed.
- `now` also prints `changes`, the line under today's range as data: a
  `kind` (`precipitation-starts`, `precipitation-eases`, `gusts`,
  `temperature` or `daylight`), its time or date and numbers, and a
  `description` in `--lang`. It is empty when nothing crosses a threshold.
  `yesterday` is yesterday's summary, and each day has `moon`,
  `snowfallSum` and `windGustsMax`.
- `now` and `air` print air quality: `current` with both indices (each a
  `value`, a `level` and a `description`) and the pollutants in µg/m³, and
  `daily` with each day's worst hour and `pollen` by kind (`grains` and
  `level`, or `null` outside Europe). In `now` it is the `air` field,
  `null` when that request failed.
- `now` also prints `tips` (`umbrella`, `sunscreen` or `jacket`) and
  `advisories` (`frost`, `ice`, `heat` or `dust`, each with
  `official: false`), with a `description` in `--lang`.
- `meta.stale` is `true` when skycast shows cached data because a request
  failed, and `meta.staleBecause` says why: `offline` or `unavailable`.
- `schemaVersion` changes only for breaking changes. New fields may appear.

```sh
skycast now Istanbul --json | jq '.current.temperature'
```

### Exit codes

| Code | Meaning                                                   |
| ---- | --------------------------------------------------------- |
| 0    | Success, including cached data shown while offline        |
| 1    | Unexpected error, or settings that can't be read or saved |
| 2    | Invalid command, option or value                          |
| 3    | Place not found                                           |
| 4    | Network unreachable or timed out, and nothing cached      |
| 5    | The weather service returned an error                     |
| 130  | Cancelled with Ctrl+C                                     |

With `--json`, errors are one JSON line on stderr:
`{"error":{"code":"LOCATION_NOT_FOUND","message":"…","exitCode":3}}`.

## Status bars

`now --format` prints one line for tmux, Waybar, polybar, i3blocks or
starship. It speaks
[wttr.in's one-line format](https://github.com/chubin/wttr.in#one-line-output),
so a line you already have keeps working: the presets `1` to `4` and all of
its `%` codes.

```sh
skycast now Istanbul --format 3            # Istanbul: ☁️ 19°C
skycast now Istanbul --format '%c %t %w'   # ☁️ 19°C ↙18 km/h
skycast now --format '%C, %h' --lang tr    # Kapalı, %78 (your default place)
```

| Code       | Shows                                                                     |
| ---------- | ------------------------------------------------------------------------- |
| `%c`       | The condition as an emoji; with `--ascii`, the mark `%x` shows            |
| `%C`       | The condition in words                                                    |
| `%x`       | A plain mark: `o` sun, `m` cloud, `=` fog, `/` rain, `*` snow, `!/` storm |
| `%t`, `%f` | Temperature, feels like                                                   |
| `%H`, `%L` | Today's high and low                                                      |
| `%h`       | Humidity                                                                  |
| `%w`       | Wind with an arrow; with `--ascii`, a compass point                       |
| `%l`       | The place                                                                 |
| `%m`       | The moon phase as an emoji (🌒); with `--ascii`, a short name (`WXC`)     |
| `%M`       | Days since new moon                                                       |
| `%p`       | Precipitation in the last hour                                            |
| `%P`       | Sea-level pressure                                                        |
| `%e`       | Dew point                                                                 |
| `%u`       | UV index                                                                  |
| `%S`, `%s` | Sunrise, sunset                                                           |
| `%D`, `%d` | Dawn and dusk (civil twilight, computed)                                  |
| `%z`       | Solar noon (computed)                                                     |
| `%T`, `%Z` | The time at the place, its time zone                                      |
| `%%`       | A percent sign                                                            |

Presets: `1` is `%c %t`, `3` is `%l: %c %t`, and `2` and `4` add the wind,
with wttr.in's 🌡️ and 🌬️ where there is Unicode. Units and language
follow your settings. Every code in wttr.in's list works; an unknown code is
a usage error (exit code 2). The line ends with one newline, and
a trailing `\n` from a wttr.in example is ignored. A status bar isn't a
terminal, so it gets plain text unless `FORCE_COLOR` is set.

**Status bars never wait.** They poll, and some give up quickly (starship
after 500 ms). So with `--format` or `--waybar`, skycast answers from the
cache even after the 10-minute TTL, up to a day, and a detached copy of the
command refreshes it in the background, at most once every two minutes.
Only the first run, or one after more than a day, waits for the network.
`--no-cache` turns this off. Install skycast globally
(`npm install --global skycast`) for status bars: `npx` checks the
registry on every run.

tmux, in `~/.tmux.conf` (tmux needs `%%` for `%`):

```sh
set -g status-interval 60
set -g status-right '#(skycast now Istanbul --format "%%c %%t") %H:%M'
```

Waybar, in `~/.config/waybar/config`. `--waybar` prints the JSON a custom
module reads: the `--format` line (`%c %t` by default), the `now` view as
the tooltip, and classes to style in `style.css`: the weather (`clear`,
`partly-cloudy`, `cloudy`, `fog`, `rain`, `snow`, `storm`), `night`, and
`stale` when the service couldn't be reached. `alt` is the condition, with
`-night` after dark, for `format-icons`.

```json
"custom/weather": {
  "exec": "skycast now Istanbul --waybar",
  "return-type": "json",
  "interval": 300
}
```

```css
#custom-weather.rain,
#custom-weather.storm {
  color: #7aa2f7;
}
#custom-weather.stale {
  opacity: 0.6;
}
```

polybar:

```ini
[module/weather]
type = custom/script
exec = skycast now Istanbul --format "%c %t"
interval = 300
```

starship, in `~/.config/starship.toml`:

```toml
[custom.weather]
command = "skycast now Istanbul --format '%c %t'"
when = true
```

## Shell completion

```sh
# bash: in ~/.bashrc
eval "$(skycast completion bash)"

# zsh: in ~/.zshrc, or save it on your $fpath
source <(skycast completion zsh)

# fish
skycast completion fish > ~/.config/fish/completions/skycast.fish
```

The scripts are generated from the command tree and complete commands,
options and their values. Nothing runs on each TAB, and the bash script
works with the bash 3.2 that macOS ships.

## How it works

```text
src/
├── cli/         commander program, commands, prompts, completion
├── renderers/   text, tables, sparklines, ASCII art, JSON (pure functions)
├── core/        models, units, place matching, weather and location services
├── providers/   WeatherProvider and GeocodingProvider, and Open-Meteo
├── infra/       HTTP client, response cache, settings store, paths
└── i18n/        English and Turkish dictionaries
```

A command runs in this order:

1. The CLI parses the arguments. A session then settles the language,
   units, terminal width, colour depth and Unicode support.
2. The location service geocodes the place and ranks the matches, asking
   only when the choice is real.
3. The weather service sends one provider request for every place, and
   converts units.
4. A renderer turns the report into text or JSON.

The dependency rules are ESLint rules (`no-restricted-imports`):

- `core` knows nothing about the CLI, HTTP or Open-Meteo.
- `renderers` never fetch.
- `providers` never render.

Services are built with plain factory functions and receive their
dependencies as arguments, so tests pass in fakes and a new data source
means two interfaces, wired in [`src/cli/container.ts`](src/cli/container.ts).

Some details are not obvious from the code layout:

- **Place matching.** A namesake only triggers the picker when its
  population is at least 1% of the best match's. That means "Paris" asks
  about Texas, while "Eskişehir" does not ask about a village of 82 people.
  Names are compared without case or accents, with extra folding for
  letters like ł, ß and ı.
- **What changes next.** An hour is wet from a 50% chance and 0.2 mm, and
  rain is easing after two hours under both 50% and 0.1 mm, so a single
  dry hour is a lull, not the end. Gusts count from 50 km/h, and only if
  they aren't blowing already. Tomorrow counts when its high is at least
  5° above or below today's. The line shows the changes that fit, rain
  first.
- **Time.** API times are wall-clock strings at the place and are never
  parsed with `new Date()`. Output is the same in every time zone.
- **Resilience.** Each attempt has its own timeout, and connection failures
  are retried with jittered back-off. Short `Retry-After` delays are
  honoured, long ones fail fast. When the service is unreachable, cached
  data up to a day old is shown with a notice. With such data to fall back
  on, attempts are shorter (3 s) and retried once, so it shows in seconds.
  `now --format` doesn't ask at all while such data exists: it answers at
  once and a detached process refreshes the cache.
  [Status bars](#status-bars) has the details.
- **Output.** Tables measure plain text, drop low-priority columns on
  narrow terminals and add colour last, so escape codes never shift
  columns. Every view fits terminals down to 30 columns. Colour comes from `NO_COLOR`, `FORCE_COLOR`, the TTY and the
  terminal's colour depth. Truecolor is downgraded to 256 or 16 colours.

## Tech stack

| Concern                  | Choice                                                                         | Why                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Language, runtime        | TypeScript (strict), Node.js 22.13+                                            | Typed end to end with no `any`; built-in `fetch` and `Intl`                                         |
| CLI                      | [commander](https://github.com/tj/commander.js) 14 + extra-typings             | The most used Node CLI framework: typed options, subcommands, no dependencies. v15 needs Node 22    |
| Prompt                   | [@inquirer/select](https://github.com/SBoudrias/Inquirer.js)                   | Cancels cleanly on Ctrl+C or a closed stdin; draws on stderr so stdout stays clean                  |
| Colour                   | [ansis](https://github.com/webdiscus/ansis)                                    | Truecolor for the temperature scale with automatic 256/16-colour fallback; picocolors has 16 only   |
| Width and wrapping       | fast-string-width, fast-wrap-ansi                                              | Same results as string-width and wrap-ansi without their import cost at startup                     |
| Spinner                  | [yocto-spinner](https://github.com/sindresorhus/yocto-spinner)                 | Tiny; loaded only when a request is slow and stderr is a terminal                                   |
| Validation               | [zod](https://zod.dev) 4                                                       | API answers and the settings file are validated before they are used                                |
| HTTP                     | built-in `fetch`                                                               | Timeouts, retries and caching fit in one small module that msw can test as is                       |
| Tables, pictures, charts | own code                                                                       | Dropping columns on narrow terminals and stable snapshots; boxen and cli-table3 can't drop columns  |
| Settings, cache          | own code on `node:fs`                                                          | XDG paths on every OS and atomic writes; `conf` ignores XDG on macOS                                |
| Build                    | [tsdown](https://tsdown.dev)                                                   | The successor tsup points to; one bundle, so the package has no runtime dependencies                |
| Tests                    | [Vitest](https://vitest.dev) 4, [msw](https://mswjs.io) 2                      | Native TypeScript and ESM; msw intercepts the real `fetch`. v4 is the last major supporting Node 20 |
| Lint, format             | ESLint 10 + typescript-eslint (strict, type-aware), Prettier                   | Type-aware rules, and import rules that keep the layers apart                                       |
| Git hooks, commits       | [lefthook](https://github.com/evilmartians/lefthook), commitlint               | One small binary for all hooks; Conventional Commits                                                |
| Releases                 | [Changesets](https://github.com/changesets/changesets), npm trusted publishing | A changelog built from pull requests, and no npm token stored in the repository                     |

The published package is a single bundled file. The libraries above are
compiled into it, and their licences ship alongside in
`dist/THIRD_PARTY_LICENSES.md`.

## Development

```sh
git clone https://github.com/mylcin/skycast.git
cd skycast
nvm use               # Node 22.18+ for the dev tools; the CLI itself runs on 22.13+
npm install           # also installs the git hooks
npm run dev -- now Istanbul
npm run check         # lint, types, formatting and tests
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the project layout, tests,
screenshots and the demo recording, and releases.

## Data and attribution

Weather data comes from [Open-Meteo](https://open-meteo.com/), air quality
and pollen from the Copernicus Atmosphere Monitoring Service (CAMS) through
Open-Meteo, and place names from [GeoNames](https://www.geonames.org/), all
under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). skycast credits
them under every result, and in the `attribution` field of JSON output.
`--compact` and `now --format`, meant for status bars, leave the credit
line out.

The Open-Meteo API is free for non-commercial use, within fair limits of
fewer than 10,000 calls a day. A request for more than 10 variables counts
as a fraction more than one call: skycast asks for about 37, so a request
counts as about four. It caches answers for 10 minutes, so even a status
bar that polls every minute makes at most 144 requests, some 550 calls, a
day; `compare` asks for all places in one request.
You can also [run your own Open-Meteo server](https://github.com/open-meteo/open-meteo)
and point skycast at it with `SKYCAST_FORECAST_URL`,
`SKYCAST_GEOCODING_URL` and `SKYCAST_AIR_QUALITY_URL`. Air quality is
cached for an hour and asks for 15 variables, one and a half calls.

## License

[MIT](LICENSE) © 2026 Mustafa Yalçın
