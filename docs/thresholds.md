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

## Tips and advisories

`now` adds at most one tip, from the forecast in hand, in this order:

| Tip       | When                                                                     |
| --------- | ------------------------------------------------------------------------ |
| Umbrella  | an hour in the next 12 is 50% likely to bring 0.2 mm (0.01 in), not snow |
| Sunscreen | daytime, and today's UV index reaches 6 (WHO: "high", protect yourself)  |
| Jacket    | it feels like 10 °C (50 °F) or less                                      |

Advisories cover today and tomorrow, in categories that national weather
services warn about. They are derived from the forecast, **never
official**: skycast says so next to each one, and JSON marks them
`official: false`. For places in Turkey it links MGM's official warnings,
[MeteoUYARI](https://www.mgm.gov.tr/meteouyari/turkiye.aspx).

| Advisory | When                                                                 | Source                                    |
| -------- | -------------------------------------------------------------------- | ----------------------------------------- |
| Frost    | the day's low is 0 °C (32 °F) or below                               | air frost                                 |
| Ice      | freezing rain is forecast, or a day with frost also has rain or snow | –                                         |
| Heat     | the day's high is 35 °C (95 °F) or more                              | JMA's "extremely hot day" (猛暑日)        |
| Dust     | desert dust near the ground reaches 45 µg/m³                         | WHO 2021 guideline for PM10, 24-hour mean |

Where frost or heat is the season's normal, a note given every day is soon
not read at all. So each day is compared with the one before it, today with
yesterday, and an advisory the day before had too is shown again only when
it is worse:

| Advisory | Worse than the day before when                            |
| -------- | --------------------------------------------------------- |
| Frost    | the low is at least 5 °C (9 °F) lower, in whole degrees   |
| Ice      | it is freezing rain now, and wasn't                       |
| Heat     | the high is at least 5 °C (9 °F) higher, in whole degrees |
| Dust     | it is at least 45 µg/m³ above yesterday's dustiest hour   |

The 5 °C step is the one that makes `now` say "warmer tomorrow". When
yesterday is unknown, the advisory is shown. JSON always has them all and
marks the ones left out of the text with `repeated: true`.
