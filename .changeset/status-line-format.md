---
'skycast': minor
---

`now --format` prints one line for status bars such as tmux, Waybar, polybar and starship. It understands wttr.in's presets `1` to `4` and its `%` codes (`%c %t %w %l` and more), so an existing status line moves over unchanged; an unknown code is a usage error. Status bars never wait: the line comes from the cache even after the 10-minute TTL, up to a day, and a detached copy of the command refreshes it in the background, at most once every two minutes.
