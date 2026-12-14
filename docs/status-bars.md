# skycast in status bars

`now --format` prints one line for tmux, polybar, i3blocks, starship or
anything else that runs a command. It speaks
[wttr.in's one-line format](https://github.com/chubin/wttr.in#one-line-output),
so a line you already have keeps working: the presets `1` to `4` and all of
its `%` codes.

```sh
skycast now Istanbul --format 3            # Istanbul: ☁️ 19°C
skycast now Istanbul --format '%c %t %w'   # ☁️ 19°C ↙18 km/h
skycast now --format '%C, %h' --lang tr    # Kapalı, %78 (your default place)
```

## Codes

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

## Status bars never wait

Status bars poll, and some give up quickly (starship after 500 ms). So
with `--format` or `--waybar`, skycast answers from the cache even after
the 10-minute TTL, up to a day, and a detached copy of the command
refreshes it in the background, at most once every two minutes.
Only the first run, or one after more than a day, waits for the network.
`--no-cache` turns this off. Install skycast globally
(`npm install --global skycast`) for status bars: `npx` checks the
registry on every run.

## tmux

In `~/.tmux.conf` (tmux needs `%%` for `%`):

```sh
set -g status-interval 60
set -g status-right '#(skycast now Istanbul --format "%%c %%t") %H:%M'
```

## Waybar

In `~/.config/waybar/config`. `--waybar` prints the JSON a custom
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

## polybar

```ini
[module/weather]
type = custom/script
exec = skycast now Istanbul --format "%c %t"
interval = 300
```

## starship

In `~/.config/starship.toml`:

```toml
[custom.weather]
command = "skycast now Istanbul --format '%c %t'"
when = true
```

## Home Assistant

A [command line sensor](https://www.home-assistant.io/integrations/command_line/)
can read `--json` for the temperature, with other readings as attributes.
Home Assistant runs the command itself, so Node.js and skycast have to be
installed where it runs: Home Assistant Core or a container you build,
not the stock Home Assistant OS image.

```yaml
command_line:
  - sensor:
      name: Istanbul temperature
      unique_id: skycast_istanbul_temperature
      command: 'skycast now Istanbul --json --units metric'
      value_template: '{{ value_json.current.temperature }}'
      unit_of_measurement: '°C'
      device_class: temperature
      state_class: measurement
      json_attributes_path: '$.current'
      json_attributes:
        - description
        - feelsLike
        - humidity
        - windSpeed
        - uvIndex
      scan_interval: 600
```

skycast caches answers for 10 minutes, so a shorter `scan_interval` only
reads the cache. [json.md](json.md) lists every field.
