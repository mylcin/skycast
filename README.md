# skycast

wttr.in-style weather that runs on your machine: no API key, no runtime
dependencies, and an answer even when the network is down. ASCII skies
that can move, daily and hourly forecasts, air quality and pollen, a
status-bar line, and weather tools for AI assistants. In English and
Turkish.

[![CI](https://github.com/mylcin/skycast/actions/workflows/ci.yml/badge.svg)](https://github.com/mylcin/skycast/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/skycast)](https://www.npmjs.com/package/skycast)
[![Node](https://img.shields.io/node/v/skycast)](https://nodejs.org)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/mylcin/skycast/badge)](https://scorecard.dev/viewer/?uri=github.com/mylcin/skycast)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18241/badge)](https://www.bestpractices.dev/projects/18241)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

```sh
npx skycast Istanbul
```

<p align="center">
  <img src="docs/demo.gif" alt="A terminal session: skycast now with rain falling from a small pixel sky beside the readings, a five-day forecast, air quality, three cities compared, status-bar lines, a Turkish one-liner and JSON piped to jq" width="740">
</p>

[Türkçe README](README.tr.md)

## Features

- **Any place on Earth.** Cities, towns and villages in any language, with
  "City, Country" or "City, Region" to be precise. When a name is ambiguous
  (Paris, London, Springfield) you pick from a list.
- **Now, daily and hourly.** A picture of the sky drawn from the readings
  (the sun or the moon where they are, the moon in its phase, the reported
  cloud, rain or snow), temperatures on a colour scale, wind arrows, UV,
  sunrise and sunset. Up to 16 days and 168 hours, with range bars and
  sparklines.
- **What changes next.** `now` adds one line when the next 12 hours or
  tomorrow bring a change: rain or snow starting or easing, strong gusts, a
  much warmer or colder day. Fixed thresholds, and the forecast's own
  probability, so it never sounds surer than the data.
- **Tips and unofficial advisories.** `now` ends with one practical tip
  (an umbrella, sunscreen, a jacket) and notes on frost, ice, extreme heat
  or desert dust today and tomorrow, each marked as not an official
  warning; places in Turkey get a link to MGM's official warnings. A note
  isn't repeated the next day unless it gets worse, so a winter of frost
  doesn't bury the day that matters.
- **Air quality and pollen.** `now` adds a line with the air-quality band
  and the day's worst pollen; `skycast air` shows the index, pollutants,
  today and tomorrow, and pollen by kind. The classes come from the EEA,
  the US EPA and MeteoSwiss, listed in [docs/thresholds.md](docs/thresholds.md).
- **Moving weather.** In a terminal, `now` lets that sky move for a
  moment (rain and sleet leaning with the wind, snow settling, fog
  drifting, lightning) and stops on the still picture; any key ends it
  sooner. `skycast live` fills the terminal with the sky and the
  readings until you press `q`. Neither ever runs in a pipe or in CI.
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
  `skycast` shows your places, and before you save any, the place your time
  zone is named after.
- **Keeps working offline, briefly.** Answers are cached for 10 minutes and
  shown with a notice for up to a day when the network is down.
- **English and Turkish.** Everything, from weather descriptions to error
  messages and help.
- **No telemetry.** skycast sends nothing but the weather requests:
  coordinates, and the place names you look up, go to Open-Meteo. No
  analytics, no accounts, no IP lookup.

## How it compares

None of these need an API key. Each does something better than the others:

|                     | skycast                                     | [wttr.in](https://github.com/chubin/wttr.in) | [weathr](https://github.com/Veirt/weathr) | [linecast](https://github.com/ashuttl/linecast) |
| ------------------- | ------------------------------------------- | -------------------------------------------- | ----------------------------------------- | ----------------------------------------------- |
| What it is          | npm CLI (Node.js 22.13+)                    | Web service you `curl`                       | Rust app                                  | Python TUI                                      |
| Install             | npm, npx                                    | Nothing to install                           | cargo, Homebrew, winget, AUR, Nix         | Homebrew, pipx, AUR, nixpkgs                    |
| Moving picture      | `now` by default, `skycast live`            | –                                            | Full-screen animated scene                | Animated radar                                  |
| Status-bar line     | wttr.in's `%` codes and presets, `--waybar` | `format=1`…`4`, `%` codes                    | –                                         | `--oneline`                                     |
| Machine output      | Versioned JSON, MCP server                  | JSON, Prometheus, PNG                        | –                                         | JSON                                            |
| Air quality, alerts | AQI and pollen; unofficial advisories       | –                                            | –                                         | Official alerts in 46 countries                 |
| Moon phase          | Yes                                         | Yes                                          | –                                         | Yes                                             |
| Languages           | English, Turkish, written by hand           | 74                                           | English                                   | 48                                              |

From each project's README in December 2026; – means it isn't mentioned
there.

## Install

```sh
npm install --global skycast
```

skycast needs Node.js 22.13 or later. `npx skycast` works without
installing, but install it for status bars: `npx` checks the registry on
every run.

## Usage

### Current weather

```sh
skycast now Istanbul
skycast Istanbul                # the same: a place on its own means "now"
skycast now "Paris, France"
skycast now --lat 41.01 --lon 28.95
skycast now Istanbul --no-picture   # only the readings
```

<img src="docs/now.svg" alt="skycast now Istanbul at sunset: a pixel sky with orange clouds and the setting sun next to the current temperature, wind, humidity, UV, air quality, today's range and sun times" width="740">

`--no-picture` leaves the picture and its animation out and gives the
readings the full width, which also suits a screen reader. For every run,
`config set picture off` or `SKYCAST_PICTURE=0`. `skycast live` is all
picture, so it draws one whatever the setting.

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

Today     Extremely poor · peak EAQI 122 at 23:00
Tomorrow  Extremely poor · peak EAQI 116 at 00:00

Pollen  Today     Tomorrow
Birch   high      very high
Grass   moderate  moderate
```

Today's peak counts the hours still ahead. The European index comes first,
the US one with `--units imperial`.
Pollen is forecast for Europe only, in season. `now` asks for air quality
alongside the forecast and leaves the line out if that request fails
(`--verbose` says why); `--format` and `--compact` don't ask for it.

### Animation

```sh
skycast now Istanbul                  # plays when the weather is new; any key ends it
skycast now Istanbul --animate        # plays this time, new or not
skycast now Istanbul --no-animate     # once without it
skycast config set animation always   # every time; off for never
skycast live Istanbul                 # full screen; q, Esc or Ctrl+C quits
```

In a terminal with 256 colours or more and Unicode, the picture is a
30 × 8 sky in half-block pixels, two to a character. It is drawn from the
report, not picked from a set: the sun or the moon at its real height for
that hour and place (facing the equator, so the sun rises on the left in
the north and on the right in the south), the moon in its phase, the cloud
cover, how hard it rains or snows, hail, fog and lying snow. With fewer
colours, `--ascii`, `NO_COLOR` or under 73 columns you get the ASCII
picture instead.

It plays when the weather is new to you: the first time you look at a
place on its own calendar day, and again when the kind of weather changes,
such as rain starting or stopping, snow or fog. Night falling isn't news.
What `now` last showed for each place is kept in the cache folder, and
`cache clear` forgets it. `--simulate` plays every time.

The animated view prints the whole static report first, then changes only
the cells of the picture that move, in place, 20 times a second for under
two seconds, and stops on its last frame, or as soon as you press a key
(Ctrl+C included, which here is no error), so what stays on screen is the
same as without it. What you type meanwhile isn't echoed over the picture.
It never runs in a pipe, without a keyboard on stdin, in CI, with
`TERM=dumb`, or with `--json`, `--compact`, `--format` or `--waybar`, and
skips itself when the report is taller than the window. `--no-animate` or
`SKYCAST_ANIMATION=0` turns it off for one run and
`config set animation off` for good; `--animate`,
`SKYCAST_ANIMATION=always` and `config set animation always` play it every
time.

`skycast live` draws on the terminal's alternate screen, so your shell
comes back as it was. It follows the window when you resize it and fetches
the readings again every 10 minutes through the cache. The cursor, the
screen and the keyboard mode are restored on every way out, Ctrl+C twice
included.

To see a condition that isn't in the sky today, for a demo or a
screenshot, both take `--simulate <condition>` and `--night`. The readings
stay real; only the condition changes. `--help` leaves these two out. The
conditions are `clear`, `partly-cloudy`, `cloudy`, `fog`, `drizzle`,
`rain`, `heavy-rain`, `freezing-rain`, `showers`, `snow`, `heavy-snow`,
`snow-showers`, `thunderstorm` and `hail`.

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

<img src="docs/now-tr.svg" alt="The same current-weather view with Turkish labels, under a clear night sky with stars and the full moon" width="740">

### Commands

| Command                                               | What it does                                                           |
| ----------------------------------------------------- | ---------------------------------------------------------------------- |
| `skycast [place]`                                     | Current weather; with no place, your default place and favourites      |
| `skycast now [place]`                                 | Current conditions with a picture of the sky; one line with `--format` |
| `skycast forecast [place] --days <1-16>`              | Daily forecast, 7 days by default                                      |
| `skycast hourly [place] --hours <1-168>`              | Hourly forecast with sparklines, 24 hours by default                   |
| `skycast compare <place> <place>…`                    | Up to 10 places side by side                                           |
| `skycast air [place]`                                 | Air quality now, today and tomorrow, and pollen                        |
| `skycast live [place]`                                | Full-screen animated weather until you press `q`                       |
| `skycast mcp`                                         | Weather tools for AI assistants, over MCP on stdio                     |
| `skycast config [list\|get\|set\|unset\|reset\|path]` | Default place, units, language, animation, theme and picture           |
| `skycast fav [add\|remove\|list]`                     | Favourite places                                                       |
| `skycast cache [info\|clear\|path]`                   | Cached answers: how many and how old, delete them, where they are      |
| `skycast completion <bash\|zsh\|fish>`                | Shell completion script                                                |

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
skycast config set animation off
skycast config set theme light     # for a light terminal background
skycast config set picture off     # only the readings
skycast fav add "Paris, France"
skycast fav add Tokyo

skycast            # your default place in full, then favourites side by side
skycast config     # what is set, and what is automatic
```

Before you save a place, skycast uses the one your time zone is named
after: Europe/Istanbul is Istanbul, America/New_York is New York. It says
so on stderr, and only takes a place on the zone's clock. Zones such as
`UTC` name no place, so plain `skycast` explains how to set one up instead.
`--json`, `--format`, `--waybar` and MCP never guess: a program names its
place.

`config reset` clears the settings and keeps your favourites. A settings
file that is no longer valid JSON is kept as `config.json.bak`. Changes are
written atomically under a lock, so two skycast processes can't overwrite
each other.

A setting is picked in this order: the flag, then an environment variable,
then the saved value, then an automatic default. Language follows your
system locale. Imperial units are the default only when both the locale
and the time zone are American, because many people elsewhere keep an
`en_US` locale.

Colours are made for a dark background. On a light one,
`config set theme light` switches to darker colours that keep text at 4.5:1
contrast, and the picture at 3:1, on white and on Solarized Light, at 256
colours as well as in full colour. Terminals that report their background in
`COLORFGBG`, such as rxvt and Konsole, get the right theme without the
setting; where it isn't set, skycast assumes a dark background.

| Where        | Settings                        | Cache                          |
| ------------ | ------------------------------- | ------------------------------ |
| Linux, macOS | `~/.config/skycast/config.json` | `~/.cache/skycast`             |
| Windows      | `%APPDATA%\skycast\config.json` | `%LOCALAPPDATA%\skycast\cache` |
| `XDG_*` set  | `$XDG_CONFIG_HOME/skycast`      | `$XDG_CACHE_HOME/skycast`      |

| Variable                                                                   | Effect                                                 |
| -------------------------------------------------------------------------- | ------------------------------------------------------ |
| `SKYCAST_LANG`, `SKYCAST_UNITS`                                            | Language and units, below the flags                    |
| `SKYCAST_ANIMATION`                                                        | `1`, `0` or `always`, below the flags                  |
| `SKYCAST_THEME`                                                            | `dark` or `light`: the colours, above `COLORFGBG`      |
| `SKYCAST_PICTURE`                                                          | `1` or `0`: the picture in `now`, below `--no-picture` |
| `SKYCAST_CONFIG_DIR`, `SKYCAST_CACHE_DIR`                                  | Where settings and cache live                          |
| `SKYCAST_FORECAST_URL`, `SKYCAST_GEOCODING_URL`, `SKYCAST_AIR_QUALITY_URL` | Another Open-Meteo server, e.g. a self-hosted one      |
| `NO_COLOR`, `FORCE_COLOR`                                                  | Turn colour off, or force it on for pipes              |
| `COLORFGBG`                                                                | Set by some terminals: picks the theme                 |
| `COLUMNS`                                                                  | Layout width                                           |

## Scripting

`--json` prints one versioned JSON document on stdout and nothing else,
for every command, and errors as one JSON line on stderr.
[docs/json.md](docs/json.md) shows a full report and lists the fields.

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

`now --format` prints one line in
[wttr.in's one-line format](https://github.com/chubin/wttr.in#one-line-output),
with its presets `1` to `4` and every `%` code, so a tmux, polybar or
starship line moves over unchanged. `now --waybar` prints the JSON a Waybar
module reads. Both answer from the cache at once and refresh it in the
background, so a bar never waits for the network.

```sh
skycast now Istanbul --format 3            # Istanbul: ☁️ 19°C
skycast now Istanbul --format '%c %t %w'   # ☁️ 19°C ↙18 km/h
skycast now Istanbul --waybar              # {"text":"☁️ 19°C","tooltip":…}
```

[docs/status-bars.md](docs/status-bars.md) has every code and configs for
tmux, Waybar, polybar, starship and Home Assistant.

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
- **Advisories.** Each day is compared with the one before, and today with
  yesterday, which comes in the same request. A frost or a hot day is said
  again only when it is 5° worse, so nothing is stored about what you have
  seen. [docs/thresholds.md](docs/thresholds.md) has the rules.
- **Time.** API times are wall-clock strings at the place and are never
  parsed with `new Date()`. Output is the same in every time zone.
- **Resilience.** Each attempt has its own timeout, and connection failures
  are retried with jittered back-off. Short `Retry-After` delays are
  honoured, long ones fail fast. When the service is unreachable, cached
  data up to a day old is shown with a notice. With such data to fall back
  on, attempts are shorter (3 s) and retried once, so it shows in seconds.
  `now --format` doesn't ask at all while such data exists: it answers at
  once and a detached process refreshes the cache.
  [docs/status-bars.md](docs/status-bars.md) has the details.
- **Output.** Tables measure plain text, drop low-priority columns on
  narrow terminals and add colour last, so escape codes never shift
  columns. Every view fits terminals down to 30 columns. Colour comes from `NO_COLOR`, `FORCE_COLOR`, the TTY and the
  terminal's colour depth. Truecolor is downgraded to 256 or 16 colours.

## Tech stack

| Concern                  | Choice                                                                         | Why                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Language, runtime        | TypeScript (strict), Node.js 22.13+                                            | Typed end to end with no `any`; built-in `fetch` and `Intl`                                        |
| CLI                      | [commander](https://github.com/tj/commander.js) 15 + extra-typings             | The most used Node CLI framework: typed options, subcommands, no dependencies                      |
| Prompt                   | [@inquirer/select](https://github.com/SBoudrias/Inquirer.js)                   | Cancels cleanly on Ctrl+C or a closed stdin; draws on stderr so stdout stays clean                 |
| Colour                   | [ansis](https://github.com/webdiscus/ansis)                                    | Truecolor for the temperature scale with automatic 256/16-colour fallback; picocolors has 16 only  |
| Width and wrapping       | fast-string-width, fast-wrap-ansi                                              | Same results as string-width and wrap-ansi without their import cost at startup                    |
| Spinner                  | [yocto-spinner](https://github.com/sindresorhus/yocto-spinner)                 | Tiny; loaded only when a request is slow and stderr is a terminal                                  |
| Validation               | [zod](https://zod.dev) 4                                                       | API answers and the settings file are validated before they are used                               |
| HTTP                     | built-in `fetch`                                                               | Timeouts, retries and caching fit in one small module that msw can test as is                      |
| Tables, pictures, charts | own code                                                                       | Dropping columns on narrow terminals and stable snapshots; boxen and cli-table3 can't drop columns |
| Settings, cache          | own code on `node:fs`                                                          | XDG paths on every OS and atomic writes; `conf` ignores XDG on macOS                               |
| Build                    | [tsdown](https://tsdown.dev)                                                   | The successor tsup points to; one bundle, so the package has no runtime dependencies               |
| Tests                    | [Vitest](https://vitest.dev) 5, [msw](https://mswjs.io) 3                      | Native TypeScript and ESM; msw intercepts the real `fetch`                                         |
| Lint, format             | ESLint 10 + typescript-eslint (strict, type-aware), Prettier                   | Type-aware rules, and import rules that keep the layers apart                                      |
| Git hooks, commits       | [lefthook](https://github.com/evilmartians/lefthook), commitlint               | One small binary for all hooks; Conventional Commits                                               |
| Releases                 | [Changesets](https://github.com/changesets/changesets), npm trusted publishing | A changelog built from pull requests, and no npm token stored in the repository                    |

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
them in one short line under every result (Open-Meteo asks for the credit
next to its data), and in full in the `attribution` field of JSON output.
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
cached for an hour and asks for 16 variables, about one and a half calls.

## License

[MIT](LICENSE) © 2026 Mustafa Yalçın
