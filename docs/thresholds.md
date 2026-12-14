# Thresholds

Every class skycast puts a name or a colour on comes from a published
scale. This page lists them, with their sources; the code keeps the same
tables in [`src/core/air.ts`](../src/core/air.ts) and
[`src/core/changes.ts`](../src/core/changes.ts).

skycast is not a health service. These are forecasts from models, and the
classes describe the forecast, not your exposure.

## Air quality

### European Air Quality Index (EAQI)

skycast shows Open-Meteo's `european_aqi`, computed from the European
Environment Agency's 2024 thresholds. The index of the worst pollutant
is the overall index; the bands' upper bounds belong to the band.

| EAQI      | Band           |
| --------- | -------------- |
| 0–20      | Good           |
| 20–40     | Fair           |
| 40–60     | Moderate       |
| 60–80     | Poor           |
| 80–100    | Very poor      |
| above 100 | Extremely poor |

Source: [Open-Meteo air quality API](https://open-meteo.com/en/docs/air-quality-api).

### US AQI

Shown first with `--units imperial`; always in JSON.

| US AQI     | Category                       |
| ---------- | ------------------------------ |
| 0–50       | Good                           |
| 51–100     | Moderate                       |
| 101–150    | Unhealthy for sensitive groups |
| 151–200    | Unhealthy                      |
| 201–300    | Very unhealthy                 |
| 301 and up | Hazardous                      |

Source: [US EPA, AirNow: AQI basics](https://www.airnow.gov/aqi/aqi-basics/).

`skycast air` also shows each day's worst hour, in the same bands.

## Pollen

Pollen is forecast by CAMS for Europe only, and only in season. The
classes are for the daily mean in grains per cubic metre, so skycast
averages each day's hourly values before it classifies them.

| Pollen  | Low  | Moderate | High   | Very high |
| ------- | ---- | -------- | ------ | --------- |
| Alder   | 1–10 | 11–69    | 70–249 | 250+      |
| Birch   | 1–10 | 11–69    | 70–299 | 300+      |
| Grass   | 1–19 | 20–49    | 50–149 | 150+      |
| Mugwort | 1–5  | 6–14     | 15–49  | 50+       |
| Ragweed | 1–5  | 6–10     | 11–39  | 40+       |
| Olive   | 1–50 | 51–200   | 201+   | –         |

Sources: MeteoSwiss,
[load classes of allergenic pollen](https://www.meteoswiss.admin.ch/dam/jcr:43b4f361-8bc1-4af7-a232-c126de0f2f80/Belastungsklassen-der-allergenen-Pollenarten_E.pdf)
(alder, birch, grass, mugwort, ragweed); the Spanish Aerobiology Network,
Galán et al. (2007), for olive, which has no very high class.

`now` names the worst pollen of the day from moderate up; `skycast air`
lists every kind in the air.

## Weather

What `now` says changes next (see `src/core/changes.ts`):

| Change                    | Metric                                  | Imperial                    |
| ------------------------- | --------------------------------------- | --------------------------- |
| Rain or snow starts       | an hour 50% likely, with 0.2 mm or more | 50% likely, 0.01 in or more |
| Rain or snow eases        | two hours under 50% and under 0.1 mm    | under 50% and under 0.01 in |
| Strong gusts              | 50 km/h                                 | 31 mph                      |
| Tomorrow warmer or colder | the high changes by 5°                  | by 9°                       |
| Warmer than yesterday     | the high differs by 2°                  | by 4°                       |

UV classes follow the WHO's UV index: 0–2 low, 3–5 moderate, 6–7 high,
8–10 very high, 11 and up extreme.
