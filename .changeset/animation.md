---
'skycast': minor
---

Moving weather, opt-in: `now --animate` plays the picture for a couple of seconds (rain leaning with the wind, drifting snow and fog, lightning, twinkling stars) and ends on the ordinary report; `config set animation on` or `SKYCAST_ANIMATION=1` makes it the default in a terminal. `skycast live [place]` fills the terminal with an animated sky and the readings until you press q, Esc or Ctrl+C, and refreshes every 10 minutes. `--simulate <condition>` and `--night` show another condition, for demos and screenshots.
