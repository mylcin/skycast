# Records docs/demo.gif with charmbracelet/vhs, against the local fixture
# server, so the recording never depends on the network or today's weather.
#
#   npm run build && vhs demo/demo.tape
#
# The "Demo GIF" workflow runs the same thing in CI.

Output docs/demo.gif
Require node

Set Shell "bash"
Set FontSize 15
Set Width 1000
Set Height 620
Set Padding 20
Set Theme "Catppuccin Mocha"
Set TypingSpeed 40ms
Set CursorBlink false

Env TZ "Europe/Istanbul"
# vhs's terminal draws 24-bit colour but says only 256, and the sky looks
# best, and as most terminals show it, in full colour.
Env COLORTERM "truecolor"
Env LANG "en_GB.UTF-8"
Env SKYCAST_FORECAST_URL "http://127.0.0.1:4580/v1/forecast"
Env SKYCAST_GEOCODING_URL "http://127.0.0.1:4580/v1/search"
Env SKYCAST_AIR_QUALITY_URL "http://127.0.0.1:4580/v1/air-quality"
Env SKYCAST_CONFIG_DIR "/tmp/skycast-demo/config"
Env SKYCAST_CACHE_DIR "/tmp/skycast-demo/cache"

Hide
# A cache left by an earlier recording would replay its weather.
Type "rm -rf /tmp/skycast-demo"
Enter
# Day or night by the sun at recording time, so the sky matches the clock,
# and raining, so the plain command shows the sky at its busiest.
Type "PORT=4580 FIXTURE_DAYLIGHT=1 FIXTURE_CONDITION=rain node scripts/fixture-server.ts > /dev/null 2>&1 & server=$!"
Enter
# vhs-action runs with CI set, and skycast never animates in CI.
Type "unset CI; alias skycast='node dist/cli.mjs'"
Enter
Sleep 1s
Type "clear"
Enter
Show

Type "skycast now Istanbul"
Sleep 300ms
Enter
Sleep 5s

Hide
Type "clear"
Enter
Show
Type "skycast forecast Istanbul --days 5"
Sleep 300ms
Enter
Sleep 3.5s

Hide
Type "clear"
Enter
Show
Type "skycast air Istanbul"
Sleep 300ms
Enter
Sleep 3.5s

Hide
Type "clear"
Enter
Show
Type "skycast compare Istanbul 'Paris, France' 'New York'"
Sleep 300ms
Enter
Sleep 3.5s

Hide
Type "clear"
Enter
Show
Type "skycast now Istanbul --format 3"
Sleep 300ms
Enter
Sleep 1s

Type "skycast now Istanbul --format '%c %t %w %h'"
Sleep 300ms
Enter
Sleep 2s

Type "skycast now İstanbul --lang tr --compact"
Sleep 300ms
Enter
Sleep 2.5s

Type "skycast now Istanbul --json | jq .current.temperature"
Sleep 300ms
Enter
Sleep 3s

# Off camera: the fixture server would otherwise outlive the recording.
Hide
Type "kill $server"
Enter
Sleep 300ms
