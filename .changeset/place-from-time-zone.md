---
'skycast': minor
---

With no place given and none saved, skycast shows the place your time zone is named after instead of the help: `skycast` (or `npx skycast`) on a machine set to Europe/Istanbul shows the weather in Istanbul, and says on stderr where it came from and how to save your own place. `now`, `forecast`, `hourly`, `air` and `live` do the same. Nothing is sent but the usual place search: no IP lookup and no location service. The place found has to keep the zone's clock, so America/Chicago never lands on a Chicago elsewhere. Zones named after no place, such as `UTC` or `Etc/GMT-3`, and failed searches still show the help. `--json`, `--format`, `--waybar` and the MCP server never guess: a program names its place.
