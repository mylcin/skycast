---
'skycast': patch
---

Air quality shows again when the European CAMS forecast falls behind. Open-Meteo then answers with zeros for the missing hours, so since 0.4.1 the air line was left out nearly everywhere; skycast now asks the global CAMS forecast for those hours instead. It is coarser and has no pollen, so the European one is still asked first.
