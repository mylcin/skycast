---
'skycast': minor
---

`now --waybar` prints the JSON a Waybar custom module reads (`"return-type": "json"`): the `--format` line as `text`, the `now` view as the `tooltip`, CSS classes for the kind of weather, `night` and `stale`, and the condition as `alt` for `format-icons`. Like `--format`, it answers from the cache at once and refreshes in the background.
