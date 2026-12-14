---
'skycast': minor
---

Air quality and pollen, from CAMS through Open-Meteo. `now` adds a line with the air-quality band and index ("Air Moderate · EAQI 52"), and the day's worst pollen from moderate up; it is fetched alongside the forecast and left out if that request fails. The new `skycast air [place]` command shows the European and US indices, PM2.5, PM10, NO₂, ozone and dust, the worst hour today and tomorrow, and pollen by kind (alder, birch, grass, mugwort, olive, ragweed; Europe only, in season). The US AQI comes first with imperial units. `--json` gains `air`, and `SKYCAST_AIR_QUALITY_URL` points skycast at another server. The classes and their sources are listed in `docs/thresholds.md`.
