---
'skycast': minor
---

**Breaking:** skycast now needs Node.js 22.13 or later. Node 20 reached the end of its support on 30 April 2026; CI now tests Node 22, 24 and 26 on Linux, macOS and Windows. Place names from the geocoding service are also stripped of control characters before they reach the terminal.
