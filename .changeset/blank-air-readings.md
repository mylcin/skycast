---
'skycast': patch
---

While CAMS data for an hour is missing, Open-Meteo sends zeros instead of nothing, and `now` showed that as the cleanest air there is ("Air Good · EAQI 0"). An index of exactly 0 now counts as no reading, along with the zero concentrations that come with it: `now` leaves the air line out, `skycast air` says "No reading for this hour yet." above the day's peaks, and `--json` has `null` instead of 0.
