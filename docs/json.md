# skycast JSON output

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
  or `automatic`), and `fav list` prints the saved places. `cache info`
  prints the `path`, the number of `entries`, their size in `bytes`, and
  when the `oldest` and the `newest` came (UTC, or `null`). Commands that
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
  `daily` with each day's worst hour (`europeanAqiMax` and `usAqiMax`,
  each with the `time` it comes; today's counts only the hours still
  ahead) and `pollen` by kind (`grains` and `level`, or `null` outside
  Europe). In `now` it is the `air` field,
  `null` when that request failed.
- `now` also prints `tips` (`umbrella`, `sunscreen` or `jacket`) and
  `advisories` (`frost`, `ice`, `heat` or `dust`, each with
  `official: false`), with a `description` in `--lang`. An advisory with
  `repeated: true` is one the day before had too and that is no worse; the
  text output leaves it out ([the rules](thresholds.md#tips-and-advisories)).
- `meta.stale` is `true` when skycast shows cached data because a request
  failed, and `meta.staleBecause` says why: `offline` or `unavailable`.
- `schemaVersion` changes only for breaking changes. New fields may appear.

```sh
skycast now Istanbul --json | jq '.current.temperature'
```

Errors are one JSON line on stderr, with the exit code the command returns
(the [exit codes](../README.md#exit-codes) are listed in the README):

```text
{"error":{"code":"LOCATION_NOT_FOUND","message":"…","exitCode":3}}
```

`skycast mcp` returns the same documents to AI assistants; see
[mcp.md](mcp.md).
