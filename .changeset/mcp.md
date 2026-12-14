---
'skycast': minor
---

`skycast mcp` serves the weather to AI assistants over the Model Context Protocol (stdio): `get_current_weather`, `get_forecast`, `get_hourly_forecast`, `compare_weather`, `get_air_quality` and `search_places`, each returning a short summary and the same JSON as `--json`. Set it up with `claude mcp add skycast -- npx -y skycast mcp` or the configs in docs/mcp.md.
