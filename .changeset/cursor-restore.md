---
'skycast': patch
---

Pressing Ctrl+C twice while the spinner was showing could leave the terminal's cursor hidden; skycast now puts the cursor (and, for the new animations, the main screen) back on every way out, including SIGTERM.
