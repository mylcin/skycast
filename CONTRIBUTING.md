# Contributing to skycast

Thanks for helping. Bug reports, ideas and pull requests are all welcome.
For anything bigger than a fix, open an issue first so we can agree on the
shape before you spend time on it.

## Setup

```sh
git clone https://github.com/mylcin/skycast.git
cd skycast
nvm use          # Node 22.18 or later: the build and release tools need it
npm install      # also installs the git hooks (lefthook)
```

The published CLI supports Node 22.13 and later. CI tests it on Node 22,
24 and 26 on Linux and Windows and on Node 24 on macOS, and installs and
runs the packed tarball on Node 22.13. The development tools need Node
22.18 or later.

## Everyday commands

| Command                  | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `npm run dev -- <args>`  | Run the CLI from source, e.g. `npm run dev -- now Berlin` |
| `npm run check`          | Lint, types, formatting and unit tests, as CI runs them   |
| `npm test`               | Unit and integration tests                                |
| `npm run coverage`       | The same with coverage (thresholds in `vitest.config.ts`) |
| `npm run build`          | Bundle to `dist/` and check the package with publint      |
| `npm run test:e2e`       | Run the built bundle as a real process (build first)      |
| `npm run screenshots`    | Regenerate the SVG screenshots in `docs/`                 |
| `npm run art`            | Draw every weather picture, by day and by night           |
| `npm run fixtures:serve` | Start the local fixture server (see below)                |

## Layout

```text
src/
├── cli/         commander program, commands, session, prompts, completion
├── renderers/   pure functions from reports to text or JSON
├── core/        domain models, units, place matching, services
├── providers/   provider interfaces and the Open-Meteo implementation
├── infra/       HTTP client, caches, settings store, paths, atomic writes
└── i18n/        en.ts and tr.ts
tests/
├── unit/        one folder per layer
├── integration/ the whole CLI in memory, with msw answering HTTP
├── e2e/         the built bundle as a child process, against the fixture server
├── fixtures/    real Open-Meteo answers
└── helpers/     msw setup, fakes, fixture loaders, the in-memory CLI runner
```

ESLint enforces the direction of dependencies. `core` must not import
`cli`, `infra` or a concrete provider, and renderers must not fetch. If the
linter stops you, the code probably belongs in another layer.

## Tests

- **No test talks to the real API.** msw fails any request without a
  handler, and the end-to-end tests use `scripts/fixture-server.ts`.
- **Fixtures are real answers.** To add one, save a response and give the
  file a name that says what it contains:

  ```sh
  curl -s 'https://geocoding-api.open-meteo.com/v1/search?name=Oslo&count=10&language=en&format=json' \
    > tests/fixtures/open-meteo/geo-oslo-en.json
  ```

  The fixture server shifts saved forecasts to the current time, so they
  never go stale. Tests that run the CLI in memory pin the clock with the
  `now` hook instead.

- **Snapshots** cover the renderers in both languages at several widths.
  After a deliberate layout change, update them with `npx vitest -u` and
  read the diff before committing.
- **Layout tests** check that no line is wider than the terminal. Keep them
  passing when you add columns.
- **Pictures** follow the rules at the top of
  `src/renderers/ascii-art.ts`: one shared cloud, precipitation centred
  under it, and a glyph of its own for each kind of weather so a picture
  reads without colour. `tests/unit/renderers/ascii-art.test.ts` checks
  them. Review a change with `npm run art` (`npm run art -- 0` for no
  colour), then regenerate the screenshots.

## Changing user-facing text

Every string lives in `src/i18n/en.ts` and `src/i18n/tr.ts`, both typed as
`Messages` in `src/i18n/types.ts`. TypeScript and
`tests/unit/i18n/messages.test.ts` fail if a key is missing in either
language. Write Turkish that reads naturally, not a word-for-word
translation.

## Adding a language

Translations are a good first contribution, and a native speaker's eye is
worth more than any tool. Open an issue first so two people don't translate
the same language.

1. Copy `src/i18n/en.ts` to `src/i18n/<code>.ts` (an ISO 639-1 code such
   as `de`) and translate every string. Weather descriptions, wind
   directions, moon phases and air-quality levels are all in there.
2. Register it in `src/i18n/index.ts` and in `LANGS` in
   `src/i18n/types.ts`, then add it to the `--lang` choices in
   `src/cli/program.ts` and the settings schema in
   `src/infra/config-store.ts`.
3. Run `npm run dev -- now Istanbul --lang <code>` and
   `npm run dev -- forecast Istanbul --lang <code>` at a narrow and a wide
   terminal. Labels are measured, so long words fit, but they should still
   read well.
4. Add a snapshot for the new language next to the Turkish ones in
   `tests/unit/renderers/`, run `npm test -- -u`, read the result, and
   commit it with the translation. `tests/unit/i18n/messages.test.ts`
   already checks every language in `LANGS` for missing keys.

Place names come from Open-Meteo in the chosen language when it has them,
and numbers and dates are formatted with `Intl`, so neither needs
translating.

## Adding a data source

A weather provider implements `WeatherProvider`, and a geocoder
implements `GeocodingProvider` (both in `src/providers/types.ts`):

1. Map the API's answers to the domain models in canonical metric units.
2. Validate responses with zod.
3. Take an `HttpClient`, so retries, timeouts and caching come for free.
4. Wire it in `src/cli/container.ts`.

## Commits and pull requests

- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/)
  (`feat:`, `fix:`, `docs:`, `test:`, `chore:`…). The commit-msg hook and
  CI check them.
- The pre-commit hook formats and lints staged files.
- If users will notice the change, add a changeset: run `npx changeset`,
  pick the bump and write one or two sentences for the changelog.

## Releasing

Releases are automated with [Changesets](https://github.com/changesets/changesets):

1. When pull requests with changesets land on `main`, the Release workflow
   opens or updates a "chore: version packages" pull request. It bumps the
   version in `package.json`, `package-lock.json` and `server.json` and
   updates `CHANGELOG.md` (`npm run version-packages`).
   That pull request is opened with the workflow's own token, which starts
   no workflows, so the Release workflow starts CI on it by hand.
2. Merging that pull request publishes to npm from GitHub Actions, through
   npm trusted publishing. No npm token is stored, and each release gets a
   provenance statement. The workflow then packs the version again, checks
   the tarball is the one npm has, and attaches it to the GitHub release
   with a signed build provenance attestation
   (`skycast-<version>.tgz.intoto.jsonl`).
3. After npm has the release, a second job updates the MCP Registry entry
   from `server.json` with `mcp-publisher`, signed in as this repository, so
   no token is stored for it either. If that job fails, the npm release
   still stands, and the entry can be published by hand from an up-to-date
   `main`: `mcp-publisher login github`, then `mcp-publisher publish`.

Trusted publishing is set up on a package that already exists, so the
very first release is manual:

```sh
npm login
npm run build
npm publish --access public
```

Then, on npmjs.com, add a trusted publisher for the package: GitHub
Actions, repository `mylcin/skycast`, workflow `release.yml`.

## Recording the demo

`demo/demo.tape` records `docs/demo.gif` with [vhs](https://github.com/charmbracelet/vhs)
against the fixture server, so the recording does not depend on the
network:

```sh
npm run build
vhs demo/demo.tape
```

Commit the new `docs/demo.gif`; the README opens with it. The "Demo GIF"
workflow does the same in CI and uploads the GIF as an artifact, for when
vhs isn't installed locally.

## Be kind

Assume good intent, keep feedback about the code, and help newcomers find
their way.
