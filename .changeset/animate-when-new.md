---
'skycast': minor
---

`skycast now` animates its picture only when the weather is new to you: the first time you look at a place on its own calendar day, and again when the kind of weather changes, such as rain starting or stopping, snow or fog. Night falling isn't news. It plays for under two seconds instead of four, and a storm's first lightning comes within them. `--animate`, `SKYCAST_ANIMATION=always` and `skycast config set animation always` play it every time, and `off` still never does. What `now` last showed for each place is kept in the cache folder; `skycast cache clear` forgets it. `--simulate` plays every time.
