# skycast for AI assistants (MCP)

`skycast mcp` runs a [Model Context Protocol](https://modelcontextprotocol.io)
server on stdin and stdout, so Claude, Cursor, VS Code and other assistants
can look up the weather with the same data and the same JSON as the
command line. There is no API key and nothing to sign up for: the server
asks Open-Meteo, like the rest of skycast, and shares its cache.

Most clients start it with `npx`, which downloads skycast the first time:

```sh
npx -y skycast mcp
```

With skycast installed globally (`npm install -g skycast`), `skycast mcp`
works the same and starts faster.

## Set it up

### Claude Code

```sh
claude mcp add skycast -- npx -y skycast mcp
```

Add `--scope user` to have it in every project.

### Claude Desktop

In Settings → Developer → Edit Config, add skycast to
`claude_desktop_config.json` and restart Claude:

```json
{
  "mcpServers": {
    "skycast": {
      "command": "npx",
      "args": ["-y", "skycast", "mcp"]
    }
  }
}
```

### Cursor

`~/.cursor/mcp.json` for every project, or `.cursor/mcp.json` in one:

```json
{
  "mcpServers": {
    "skycast": {
      "command": "npx",
      "args": ["-y", "skycast", "mcp"]
    }
  }
}
```

### VS Code

`.vscode/mcp.json` in the workspace, or **MCP: Add Server** from the
command palette:

```json
{
  "servers": {
    "skycast": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "skycast", "mcp"]
    }
  }
}
```

### Windows

Some clients can't start `npx` directly on Windows. Use `cmd` to run it:
`"command": "cmd"` with `"args": ["/c", "npx", "-y", "skycast", "mcp"]`.

### Units, language and a default place

The server follows the same settings as the command line: what you saved
with `skycast config set`, then `SKYCAST_UNITS` and `SKYCAST_LANG`, then
your locale. To fix them for the assistant only, set the variables in the
client's config:

```json
{
  "mcpServers": {
    "skycast": {
      "command": "npx",
      "args": ["-y", "skycast", "mcp"],
      "env": { "SKYCAST_UNITS": "imperial", "SKYCAST_LANG": "en" }
    }
  }
}
```

A call can still ask for other units or the other language. A call that
names no place gets your default place (`skycast config set city …`).

## Tools

Every tool is read-only. Places are names in any language (add the country
after a comma to be precise: `"Paris, France"`) or `latitude` and
`longitude`; `country` narrows the search to one ISO country code.
`units` (`metric` or `imperial`) and `lang` (`en` or `tr`) are optional
everywhere.

| Tool                  | What it returns                                                                                                             | Its own arguments   |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| `get_current_weather` | Conditions now, today's range, sunrise and sunset, what changes in the next hours, a practical tip, advisories, air quality | –                   |
| `get_forecast`        | Daily highs and lows, conditions, precipitation, snow, wind, UV, sun and moon                                               | `days`: 1–16 (7)    |
| `get_hourly_forecast` | Temperature, precipitation chance and amount, conditions and wind, hour by hour                                             | `hours`: 1–168 (24) |
| `compare_weather`     | Conditions and today's range for 2–10 places, one result per place                                                          | `places`            |
| `get_air_quality`     | European and US AQI, pollutants, today's and tomorrow's peaks, pollen (Europe only)                                         | –                   |
| `search_places`       | Matching places, best first, with coordinates, region, country and time zone                                                | `query`             |

Each result has:

- a short plain-text summary, like `--compact` on the command line;
- the full JSON, exactly what `--json` prints (see [JSON](../README.md#json)), as
  `structuredContent` and, for older clients, as text.

A place that can't be found, or a network error, comes back as a tool
error (`isError`) with the same message the command line prints, so the
assistant can correct itself or tell you. `compare_weather` reports each
place on its own: one unknown name doesn't sink the rest.

## Details

- Protocol versions 2025-11-25, 2025-06-18, 2025-03-26 and 2024-11-05.
  The server uses the client's version when it knows it.
- stdout carries only the protocol. Warnings (an ambiguous place name,
  data served from the offline cache) and `--verbose` logs go to stderr,
  which most clients keep in their MCP log.
- Calls run side by side and can be cancelled. The server exits when its
  input closes.
- It sends nothing anywhere except the weather requests to Open-Meteo:
  coordinates and the place names you look up. No telemetry.
- Weather data is by [Open-Meteo.com](https://open-meteo.com), air quality
  by CAMS via Open-Meteo, place names from GeoNames, all CC BY 4.0. The
  results carry the attribution, and the server asks assistants to credit
  Open-Meteo when they show the data.

## Try it by hand

The MCP Inspector lists the tools and calls them from a browser:

```sh
npx @modelcontextprotocol/inspector npx -y skycast mcp
```

Or talk to it directly; each line is one JSON-RPC message:

```sh
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"me","version":"1"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_current_weather","arguments":{"place":"Istanbul"}}}' \
  | npx -y skycast mcp
```
