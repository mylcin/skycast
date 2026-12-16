---
'skycast': minor
---

`skycast air` says when each day is at its worst: "Today Extremely poor · peak EAQI 122 at 23:00". Today's peak counts only the hours still ahead, the current one included, so a bad night that is over no longer sets the day's band; tomorrow's covers the whole day. In `--json`, `europeanAqiMax` and `usAqiMax` in each day gain the `time` of the peak, and today's follow the same rule.
