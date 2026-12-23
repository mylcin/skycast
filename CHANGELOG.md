# skycast

## 0.6.0

### Minor Changes

- [#42](https://github.com/mylcin/skycast/pull/42) [`eb06a2e`](https://github.com/mylcin/skycast/commit/eb06a2e87cdaaf68ace8ee6bd872a07dcf3b6ec5) Thanks [@mylcin](https://github.com/mylcin)! - `skycast cache info` shows where the cached answers are, how many there are, their size, and how old the newest and the oldest are. `--json` prints the same as data.

- [#42](https://github.com/mylcin/skycast/pull/42) [`eb06a2e`](https://github.com/mylcin/skycast/commit/eb06a2e87cdaaf68ace8ee6bd872a07dcf3b6ec5) Thanks [@mylcin](https://github.com/mylcin)! - Advisories are no longer repeated day after day. Frost, ice, extreme heat or dust that the day before had too is shown again only when it is worse: 5 °C (9 °F) colder or hotter, freezing rain after ordinary ice, or much more dust. A place where it freezes all winter now gets the note when the cold arrives and when it deepens. JSON and MCP still list every advisory, with a new `repeated` field. Plain `skycast` compares with yesterday as `now` does, so it also says how much warmer or colder today is.

- [#42](https://github.com/mylcin/skycast/pull/42) [`eb06a2e`](https://github.com/mylcin/skycast/commit/eb06a2e87cdaaf68ace8ee6bd872a07dcf3b6ec5) Thanks [@mylcin](https://github.com/mylcin)! - `now` can leave its picture out: `--no-picture` for one run, `skycast config set picture off` or `SKYCAST_PICTURE=0` for every run, plain `skycast` included. The readings take the full width and nothing animates, which also suits a screen reader. Without the setting nothing changes.

- [#42](https://github.com/mylcin/skycast/pull/42) [`eb06a2e`](https://github.com/mylcin/skycast/commit/eb06a2e87cdaaf68ace8ee6bd872a07dcf3b6ec5) Thanks [@mylcin](https://github.com/mylcin)! - `skycast now --help` and `skycast live --help` are shorter: `--simulate` and `--night`, which are for demos and screenshots, are left out of help and shell completion. They work as before, and the README lists the conditions.

## 0.5.0

### Minor Changes

- [#36](https://github.com/mylcin/skycast/pull/36) [`cdd6b89`](https://github.com/mylcin/skycast/commit/cdd6b89b4804992a04b22cbae7f5e3adba9ca10b) Thanks [@mylcin](https://github.com/mylcin)! - `skycast air` says when each day is at its worst: "Today Extremely poor · peak EAQI 122 at 23:00". Today's peak counts only the hours still ahead, the current one included, so a bad night that is over no longer sets the day's band; tomorrow's covers the whole day. In `--json`, `europeanAqiMax` and `usAqiMax` in each day gain the `time` of the peak, and today's follow the same rule.

- [#36](https://github.com/mylcin/skycast/pull/36) [`119d947`](https://github.com/mylcin/skycast/commit/119d947bc74292b3ecd42d08fa3670800a32748e) Thanks [@mylcin](https://github.com/mylcin)! - `skycast now` animates its picture only when the weather is new to you: the first time you look at a place on its own calendar day, and again when the kind of weather changes, such as rain starting or stopping, snow or fog. Night falling isn't news. It plays for under two seconds instead of four, and a storm's first lightning comes within them. `--animate`, `SKYCAST_ANIMATION=always` and `skycast config set animation always` play it every time, and `off` still never does. What `now` last showed for each place is kept in the cache folder; `skycast cache clear` forgets it. `--simulate` plays every time.

- [#36](https://github.com/mylcin/skycast/pull/36) [`13fd801`](https://github.com/mylcin/skycast/commit/13fd801a8acdea84dd34a0c6ff167f7ce1e004e5) Thanks [@mylcin](https://github.com/mylcin)! - A light theme for terminals with a light background: `skycast config set theme light`, or `SKYCAST_THEME=light`. Temperatures, UV, air quality, rain and the ASCII picture take darker colours that keep text at 4.5:1 contrast and the picture at 3:1, on white and on Solarized Light, at 256 colours as well as in full colour. Terminals that report their background in `COLORFGBG`, such as rxvt and Konsole, get it without the setting; elsewhere skycast still assumes a dark background.

- [#36](https://github.com/mylcin/skycast/pull/36) [`a5076a7`](https://github.com/mylcin/skycast/commit/a5076a7a888f3c1cfebe6246e5e365ce301f8838) Thanks [@mylcin](https://github.com/mylcin)! - With no place given and none saved, skycast shows the place your time zone is named after instead of the help: `skycast` (or `npx skycast`) on a machine set to Europe/Istanbul shows the weather in Istanbul, and says on stderr where it came from and how to save your own place. `now`, `forecast`, `hourly`, `air` and `live` do the same. Nothing is sent but the usual place search: no IP lookup and no location service. The place found has to keep the zone's clock, so America/Chicago never lands on a Chicago elsewhere. Zones named after no place, such as `UTC` or `Etc/GMT-3`, and failed searches still show the help. `--json`, `--format`, `--waybar` and the MCP server never guess: a program names its place.

### Patch Changes

- [#36](https://github.com/mylcin/skycast/pull/36) [`313abf2`](https://github.com/mylcin/skycast/commit/313abf271264a5e8b5c9b877de3f0ccd06c08081) Thanks [@mylcin](https://github.com/mylcin)! - Clearer wording. The air line reads "Air quality moderate · EAQI 52" ("Hava kalitesi orta" in Turkish, where "Hava Orta" read as "the weather is average"). A shower that is easing gives the chance after it: "Rain easing from 17:00 (then 10%)". `skycast air` says "No pollen in the air." on its own line, and `skycast --help` describes what skycast does today: the sky, forecasts, air quality, comparisons, status bars and AI assistants.

## 0.4.3

### Patch Changes

- [#33](https://github.com/mylcin/skycast/pull/33) [`b5df756`](https://github.com/mylcin/skycast/commit/b5df7562fc3a65164e2e41d074054591e809d24b) Thanks [@mylcin](https://github.com/mylcin)! - `now --format` prints a format such as `toString`, `valueOf` or `constructor` as text, like any other word. These names used to stop skycast with "Something went wrong: e.map is not a function".

## 0.4.2

### Patch Changes

- [#29](https://github.com/mylcin/skycast/pull/29) [`55e9b93`](https://github.com/mylcin/skycast/commit/55e9b9317c37537faa463df467e13ad3ae2e777b) Thanks [@mylcin](https://github.com/mylcin)! - A place on its own takes `now`'s options too: `skycast Istanbul --animate`, `--format`, `--waybar`, `--simulate` and `--lat`/`--lon` used to stop with "unknown option". A mistyped command is still caught: `skycast forcast` asks whether you meant `forecast`.

- [#29](https://github.com/mylcin/skycast/pull/29) [`f394610`](https://github.com/mylcin/skycast/commit/f394610a805f2b2f5a3d53d071eed61c67e59ec3) Thanks [@mylcin](https://github.com/mylcin)! - Air quality shows again when the European CAMS forecast falls behind. Open-Meteo then answers with zeros for the missing hours, so since 0.4.1 the air line was left out nearly everywhere; skycast now asks the global CAMS forecast for those hours instead. It is coarser and has no pollen, so the European one is still asked first.

- [#29](https://github.com/mylcin/skycast/pull/29) [`f242550`](https://github.com/mylcin/skycast/commit/f24255060ed396b79aa5a1c015a10d7cedc0feff) Thanks [@mylcin](https://github.com/mylcin)! - An overcast sky looks like one: a grey deck from overhead to the horizon, its rolls crowding together into haze as they recede, instead of a blur with blue holes. Under a whole deck, or behind rain and snow, the moon only lightens the cloud a little instead of making a bright smudge; the sun lightens it by day and warms its far edge at sunset; at night the lights below glow faintly on it. At 256 colours, cloudy greys stay grey instead of turning teal or lavender.

## 0.4.1

### Patch Changes

- [#27](https://github.com/mylcin/skycast/pull/27) [`8b37b7c`](https://github.com/mylcin/skycast/commit/8b37b7c2eede22a017f1646c7e0e2c3461492a7e) Thanks [@mylcin](https://github.com/mylcin)! - While CAMS data for an hour is missing, Open-Meteo sends zeros instead of nothing, and `now` showed that as the cleanest air there is ("Air Good · EAQI 0"). An index of exactly 0 now counts as no reading, along with the zero concentrations that come with it: `now` leaves the air line out, `skycast air` says "No reading for this hour yet." above the day's peaks, and `--json` has `null` instead of 0.

- [#27](https://github.com/mylcin/skycast/pull/27) [`88047df`](https://github.com/mylcin/skycast/commit/88047df17ec7b036099943dc94932f539ffd3fbc) Thanks [@mylcin](https://github.com/mylcin)! - The credit line under each view is one short line, naming each source once: "Data: Open-Meteo.com · GeoNames.org · CAMS (Copernicus) · CC BY 4.0" ("Veri: …" in Turkish). It breaks between sources on narrow terminals. `--json` keeps the full credits in `attribution`.

- [#27](https://github.com/mylcin/skycast/pull/27) [`5183dd4`](https://github.com/mylcin/skycast/commit/5183dd4e6720c92da63377a74406f9fededb0b6c) Thanks [@mylcin](https://github.com/mylcin)! - The sky draws in full colour in Terminal.app on macOS 26. That Terminal draws 24-bit colour and says so in `COLORTERM`, but Node answers 256 colours for it without reading `COLORTERM`, so the sky broke into coarse grey blocks. skycast now believes `COLORTERM=truecolor` (or `24bit`) first, as most colour libraries do.

## 0.4.0

### Minor Changes

- [#22](https://github.com/mylcin/skycast/pull/22) [`c13dd16`](https://github.com/mylcin/skycast/commit/c13dd161d26230da6f281e374c02b2b681902dd3) Thanks [@mylcin](https://github.com/mylcin)! - Air quality and pollen, from CAMS through Open-Meteo. `now` adds a line with the air-quality band and index ("Air Moderate · EAQI 52"), and the day's worst pollen from moderate up; it is fetched alongside the forecast and left out if that request fails. The new `skycast air [place]` command shows the European and US indices, PM2.5, PM10, NO₂, ozone and dust, the worst hour today and tomorrow, and pollen by kind (alder, birch, grass, mugwort, olive, ragweed; Europe only, in season). The US AQI comes first with imperial units. `--json` gains `air`, and `SKYCAST_AIR_QUALITY_URL` points skycast at another server. The classes and their sources are listed in `docs/thresholds.md`.

- [#22](https://github.com/mylcin/skycast/pull/22) [`42735fe`](https://github.com/mylcin/skycast/commit/42735fe4acab5a004f9ea83e6cb7d7401b648079) Thanks [@mylcin](https://github.com/mylcin)! - A sky drawn from the readings: in terminals with 256 colours and Unicode, `now` shows a 30 × 8 half-block sky with the sun or the moon at its real height and phase for the hour and place, the reported cloud cover, rain, sleet, hail, snow, fog and lying snow; the ASCII pictures stay for other terminals, `--ascii`, `NO_COLOR` and narrow windows. Moving weather, on by default in a terminal: `now` lets that sky move for four seconds, writing only the cells that change, and stops on the still picture. Any key, Ctrl+C included, ends it sooner with exit code 0, and what is typed meanwhile is never echoed over the picture. `--no-animate`, `SKYCAST_ANIMATION=0` or `config set animation off` turn it off; it never runs in a pipe, without a keyboard on stdin, in CI, with `TERM=dumb`, or with `--json`, `--compact`, `--format` or `--waybar`. `skycast live [place]` fills the terminal with an animated sky and the readings until you press q, Esc or Ctrl+C, and refreshes every 10 minutes. `--simulate <condition>` and `--night` show another condition, for demos and screenshots.

- [#22](https://github.com/mylcin/skycast/pull/22) [`9b5c95e`](https://github.com/mylcin/skycast/commit/9b5c95e3bcb23d1a4085920ee610a3edbfec7aec) Thanks [@mylcin](https://github.com/mylcin)! - `skycast mcp` serves the weather to AI assistants over the Model Context Protocol (stdio): `get_current_weather`, `get_forecast`, `get_hourly_forecast`, `compare_weather`, `get_air_quality` and `search_places`, each returning a short summary and the same JSON as `--json`. Set it up with `claude mcp add skycast -- npx -y skycast mcp` or the configs in docs/mcp.md.

- [#22](https://github.com/mylcin/skycast/pull/22) [`ef8ac61`](https://github.com/mylcin/skycast/commit/ef8ac61161e0e2d6e285ac49463052b732440cea) Thanks [@mylcin](https://github.com/mylcin)! - `now` compares today with yesterday ("6° colder than yesterday"), shows how long the day is and how much daylight it gained or lost, and names the moon phase with how much of it is lit. On the shortest and longest day of the year it says that the days turn. The daily forecast shows fresh snow in centimetres (inches) on snow days and adds a gusts column when there is room. Status lines gain wttr.in's `%m` (moon emoji), `%M` (moon day) and `%e` (dew point), and `--json` adds `yesterday`, `dewPoint`, `snowfallSum`, `windGustsMax` and `moon`.

- [#22](https://github.com/mylcin/skycast/pull/22) [`3464ba0`](https://github.com/mylcin/skycast/commit/3464ba06727d48199bb90751f192e3992c0398cb) Thanks [@mylcin](https://github.com/mylcin)! - **Breaking:** skycast now needs Node.js 22.13 or later. Node 20 reached the end of its support on 30 April 2026; CI now tests Node 22, 24 and 26 on Linux, macOS and Windows. Place names from the geocoding service are also stripped of control characters before they reach the terminal.

- [#22](https://github.com/mylcin/skycast/pull/22) [`a00c1ff`](https://github.com/mylcin/skycast/commit/a00c1ff4fa06248ad47c02219363a85e2055156d) Thanks [@mylcin](https://github.com/mylcin)! - `now` ends with one practical tip, taken from the forecast: an umbrella when an hour in the next 12 is likely wet, sunscreen when the UV index reaches 6, a jacket when it feels like 10 °C or less. It also notes frost, ice, extreme heat (35 °C) and desert dust for today and tomorrow, each marked "not an official warning", with a link to MGM's official warnings for places in Turkey. `--json` gains `tips` and `advisories` (`official: false`); status lines, `--compact` and the Waybar tooltip leave them out.

- [#22](https://github.com/mylcin/skycast/pull/22) [`b6353d3`](https://github.com/mylcin/skycast/commit/b6353d31e8d2591eddf3e41b37a343a848eb8f2b) Thanks [@mylcin](https://github.com/mylcin)! - Status lines support wttr.in's last three codes: `%D` (dawn), `%z` (solar noon) and `%d` (dusk), computed for the place with formulas ported from SunCalc. Every wttr.in one-line code now works.

- [#22](https://github.com/mylcin/skycast/pull/22) [`b6353d3`](https://github.com/mylcin/skycast/commit/b6353d31e8d2591eddf3e41b37a343a848eb8f2b) Thanks [@mylcin](https://github.com/mylcin)! - `now --waybar` prints the JSON a Waybar custom module reads (`"return-type": "json"`): the `--format` line as `text`, the `now` view as the `tooltip`, CSS classes for the kind of weather, `night` and `stale`, and the condition as `alt` for `format-icons`. Like `--format`, it answers from the cache at once and refreshes in the background.

### Patch Changes

- [#22](https://github.com/mylcin/skycast/pull/22) [`e78f80c`](https://github.com/mylcin/skycast/commit/e78f80c8f2d5e22f317f233cc83112231e5dd571) Thanks [@mylcin](https://github.com/mylcin)! - Pressing Ctrl+C twice while the spinner was showing could leave the terminal's cursor hidden; skycast now puts the cursor (and, for the new animations, the main screen) back on every way out, including SIGTERM.

- [#22](https://github.com/mylcin/skycast/pull/22) [`b6353d3`](https://github.com/mylcin/skycast/commit/b6353d31e8d2591eddf3e41b37a343a848eb8f2b) Thanks [@mylcin](https://github.com/mylcin)! - In English, a snow day's chance of precipitation says "snow 80%" instead of "rain 80%", and tables with snow call the column "Precip.".

## 0.3.0

### Minor Changes

- [#20](https://github.com/mylcin/skycast/pull/20) [`e23f62f`](https://github.com/mylcin/skycast/commit/e23f62f40f96aac9f8efa606094fc1d49a17a4f3) Thanks [@mylcin](https://github.com/mylcin)! - `now --format` prints one line for status bars such as tmux, Waybar, polybar and starship. It understands wttr.in's presets `1` to `4` and its `%` codes (`%c %t %w %l` and more), so an existing status line moves over unchanged; an unknown code is a usage error. Status bars never wait: the line comes from the cache even after the 10-minute TTL, up to a day, and a detached copy of the command refreshes it in the background, at most once every two minutes.

## 0.2.0

### Minor Changes

- [#9](https://github.com/mylcin/skycast/pull/9) [`831aabc`](https://github.com/mylcin/skycast/commit/831aabc276c0295b00d62c85d409706e4f18ffcc) Thanks [@mylcin](https://github.com/mylcin)! - Redrawn weather pictures: a crescent moon, a sun rising behind the partly cloudy sky, two cloud banks for overcast, rain centred under its cloud, and a lightning bolt that no longer looks like rain without colour. Showers and snow showers now show the sun or the stars of their clear spells, and hail has its own picture.
  
  The hourly temperature chart no longer stretches a change of a degree or two to its full height, and an hourly window without temperatures no longer prints "Infinity". Settings written by a newer skycast are kept when an older one saves the file. JSON output now says why stale data is shown (`meta.staleBecause`).

- [#9](https://github.com/mylcin/skycast/pull/9) [`831aabc`](https://github.com/mylcin/skycast/commit/831aabc276c0295b00d62c85d409706e4f18ffcc) Thanks [@mylcin](https://github.com/mylcin)! - `now` says what changes next: one line under today's range when, in the next 12 hours, rain or snow becomes likely or eases, or strong gusts start, or when tomorrow is at least 5° warmer or colder. The thresholds are fixed and the forecast's probability is always shown. `now --json` has the same as a `changes` array, and hourly JSON gains `windGusts`.

### Patch Changes

- [#11](https://github.com/mylcin/skycast/pull/11) [`83fcb71`](https://github.com/mylcin/skycast/commit/83fcb717cdae5a3ce7887d04aefb9b4e97a08a3a) Thanks [@mylcin](https://github.com/mylcin)! - Offline answers from the cache arrive in about 6 s instead of 25 s on a network that drops packets: when a usable stale entry exists, each attempt times out after 3 s and is retried once.

- [#11](https://github.com/mylcin/skycast/pull/11) [`6da17ce`](https://github.com/mylcin/skycast/commit/6da17ce02d0b5a1a535e5c0951300e17f34ac8f7) Thanks [@mylcin](https://github.com/mylcin)! - Taking over a settings lock left by a crashed run no longer lets two skycast processes write at once.

## 0.1.0

### Minor Changes

- [`9e299f4`](https://github.com/mylcin/skycast/commit/9e299f4a2bbdaa2b7cf147813a42661018b760e2) - First release: current weather, daily and hourly forecasts and side-by-side comparisons in the terminal, with ASCII art, colour-coded temperatures, English and Turkish output, JSON for scripts, favourites, settings, an offline cache and shell completion.

All notable changes are listed here. Entries are written by
[Changesets](https://github.com/changesets/changesets) when a release is
cut; see [CONTRIBUTING.md](CONTRIBUTING.md#releasing).
