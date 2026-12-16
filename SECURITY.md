# Security policy

## Supported versions

skycast is before 1.0. Only the latest minor release gets fixes; a fix
ships as a new patch or minor release on npm.

| Version         | Supported |
| --------------- | --------- |
| Latest 0.x      | Yes       |
| Older than that | No        |

## Reporting a vulnerability

Please don't open a public issue. Report it privately through GitHub:
**Security → Report a vulnerability** on
[github.com/mylcin/skycast](https://github.com/mylcin/skycast/security/advisories/new).

Include the skycast version (`skycast --version`), your OS and Node version,
and the smallest command or input that shows the problem. You should get a
first answer within a week. Once a fix is released, the advisory is
published with credit to you, unless you prefer otherwise.

## What is in scope

skycast is a command-line tool and a local MCP server. It sends requests
only to Open-Meteo (or to the URLs set in `SKYCAST_*_URL`), stores settings
and a cache in your user folders, and never runs as a service. Things worth
reporting include:

- Text from an API answer, the cache or the settings file that can inject
  terminal escape sequences or break out of JSON output.
- Settings or cache files written with permissions that let other users
  read or change them.
- Input to `skycast mcp` that makes it read or write files, run commands,
  or send requests anywhere other than the weather APIs.
- A published package that differs from this repository: every release is
  built by GitHub Actions and published with
  [npm provenance](https://docs.npmjs.com/generating-provenance-statements).

Wrong forecasts and missing places come from the data, not from skycast;
those belong with [Open-Meteo](https://github.com/open-meteo/open-meteo).

## Verifying a release

npm checks the provenance of what you installed with `npm audit signatures`.
Releases after 0.4.2 also carry the npm tarball and a signed build
provenance attestation for it on their GitHub release. To check version
`X.Y.Z` with the GitHub CLI:

```sh
gh release download vX.Y.Z --repo mylcin/skycast --pattern 'skycast-*'
gh attestation verify skycast-X.Y.Z.tgz --repo mylcin/skycast
```

`--bundle skycast-X.Y.Z.tgz.intoto.jsonl` checks the attached attestation
instead of asking GitHub for it. The tarball is byte for byte the one on
npm (`npm pack skycast@X.Y.Z`).
