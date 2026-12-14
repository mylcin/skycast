---
'skycast': patch
---

The sky draws in full colour in Terminal.app on macOS 26. That Terminal draws 24-bit colour and says so in `COLORTERM`, but Node answers 256 colours for it without reading `COLORTERM`, so the sky broke into coarse grey blocks. skycast now believes `COLORTERM=truecolor` (or `24bit`) first, as most colour libraries do.
