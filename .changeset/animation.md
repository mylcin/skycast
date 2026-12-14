---
'skycast': minor
---

A sky drawn from the readings: in terminals with 256 colours and Unicode, `now` shows a 30 × 8 half-block sky with the sun or the moon at its real height and phase for the hour and place, the reported cloud cover, rain, sleet, hail, snow, fog and lying snow; the ASCII pictures stay for other terminals, `--ascii`, `NO_COLOR` and narrow windows. Moving weather, opt-in: `now --animate` lets that sky move for four seconds, writing only the cells that change, and stops on the still picture; `config set animation on` or `SKYCAST_ANIMATION=1` makes it the default in a terminal. `skycast live [place]` fills the terminal with an animated sky and the readings until you press q, Esc or Ctrl+C, and refreshes every 10 minutes. `--simulate <condition>` and `--night` show another condition, for demos and screenshots.
