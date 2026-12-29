# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Paper Globe: a browser geography quiz (country names, capitals, flags, locations). It was
"Geo Quiz" until ADR 0033; the repo, packages, settings and storage keys keep that name. It is a
personal learning project. Repo: `github.com/kiple03/geo-quiz` (public), default branch `main`.

| Path              | Contents                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------ |
| `frontend/`       | Vite 8 + React 19 + TypeScript 6.0, ESLint, Prettier, Vitest + RTL                                     |
| `data/`           | `build.ts` generates `frontend/public/data/` (countries, world map, areas/, flags/, outlines/, facts/) |
| `backend/`        | Spring Boot 4.1, Java 25, Maven wrapper (ADR 0010): accounts, scores, the Daily voyage                 |
| `deploy/`         | Images, compose file, server setup, deploy and backup scripts (ADR 0033)                               |
| `docs/hosting.md` | How the site is hosted: setup, deploys, restore                                                        |
| `docs/voyage.md`  | The Daily voyage's folder: format, adding days (never the real one here)                               |
| `docs/decisions/` | ADRs (`NNNN-short-title.md`). Never rewrite a merged ADR; supersede it                                 |
| `docs/backlog.md` | Deferred design items for planned features; check it before starting one                               |
| `docs/previews/`  | Agreed mock-ups of planned screens, one folder per feature (with its ADR)                              |

## The guides

Each folder below has a `CLAUDE.md` of its own, which Claude Code loads when it reads a file in that
folder. A shell command such as `cat` may not load it, and planning or reviewing may not open a file there:
read the guide yourself first then.

| Guide in                            | About                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------- |
| `frontend/`                         | Folders, look, settings, header, pages, account, API calls, tests         |
| `frontend/src/game/`                | Rounds: modes, start screens, answering, results, saving                  |
| `frontend/src/game/fill/`           | Fill the map                                                              |
| `frontend/src/game/areas/`          | States and counties                                                       |
| `frontend/src/game/letters/`        | A to Z                                                                    |
| `frontend/src/game/cities/`         | Find the city                                                             |
| `frontend/src/game/overland/`       | Overland                                                                  |
| `frontend/src/map/`                 | The flat maps: zoom, detail, small countries, paper                       |
| `frontend/src/screens/home/`        | The home page and the intro                                               |
| `frontend/src/screens/leaderboard/` | The leaderboards                                                          |
| `frontend/src/screens/progress/`    | Discoveries (`/me`), its globe, players' pages                            |
| `frontend/src/screens/voyage/`      | The Daily voyage, also its round in `frontend/src/game/voyage/`           |
| `backend/`                          | The API, database, accounts, limits, and the rules of each kind of result |
| `data/`                             | Building the dataset                                                      |
| `deploy/`                           | Hosting                                                                   |

**Keeping them short.** A line belongs here only if it is a rule, a trap, or a reason that the code
doesn't show; how a component looks or is put together stays in the code and its ADR. Put it in the
guide of the folder it is about, and in this file only if it holds across folders. Change the line
that is there rather than add one beside it.

## Architecture: static data first (ADR 0001)

- Country data is generated ahead of time by `data/build.ts` and committed as static JSON that the
  frontend loads directly. The backend is for user data only: it doesn't serve country data (ADR 0010),
  but reads the same generated files to check answers.
- Never hand-edit `frontend/public/data/`. Change `data/build.ts` and regenerate.
- The client downloads the whole dataset, so watch its size (especially map geometry). Keep the JSON
  schema stable and typed in the frontend.
- The `Country` type and `parseCountries()` in `frontend/src/data/` are shared with `data/build.ts`, as
  are the flag rules (`data/flags.ts`) and the spelling and names (`game/typing/`). Node runs that code
  directly, so imports there need `.ts` extensions.
- `[lon, lat]` in `Country.capitalPositions` (same order as `capitals`), but `[lat, lon]` in `latlng`.
- Countries and territories (ADR 0027): `Country.isCountry` is true for independent places plus
  Palestine, Taiwan and Kosovo (197). A round asks only about countries unless
  `RoundConfig.territories`; left-out places are neutral land.
- Significant decisions get a new ADR in `docs/decisions/` and a row in its `README.md`.
  Fix an ADR freely in the PR that adds it (review findings included); once merged to
  `main`, a changed decision needs a new ADR that supersedes it. Many are partly superseded: the
  guides say what holds now.

## Rules that cross folders

- **A new game** is its folder and an entry in `frontend/src/game/games.ts` (ADR 0074; the rest is in
  `frontend/src/game/CLAUDE.md`). A mode also needs its id and methods in the backend's `round/GameModes` (or its
  rounds can't be saved; `GameModesTests`), and its globe, or that it has none, in `progress/GlobeGame`. The Daily voyage names its own
  games (`game/voyage/pickRound`), so a new one isn't in it.
- **Privacy page** (`PrivacyScreen`, ADR 0033): a promise. A new stored field, provider or keeping time
  changes it, and its date.
- **The Daily voyage's days to come are secret.** Never put the real voyage, or a hint of it, in this
  repository, an issue or a PR. Neither the API nor the page may tell today's country before its round is done.
- **Weaknesses not yet fixed** never go in an issue, PR or commit: the repository is public.
- **A new kind of resource** (script, font, image source, inline style) must pass the site's CSP, which dev
  doesn't have: check it in the web image (`deploy/CLAUDE.md`).
- Playing never needs an account or the API.

## Commands

Node 24 (`.nvmrc`). The developer is on Windows (PowerShell or Git Bash). Run from
`frontend/`:

```sh
npm install
npm run dev            # http://localhost:5173
npm run lint           # ESLint
npm run format         # Prettier write; format:check to only check
npm run typecheck      # tsc -b
npm test               # Vitest watch mode
npm run test:run       # Vitest single run
npx vitest run src/App.test.tsx        # one test file
npx vitest run -t "name of the test"   # tests matching a name
npm run build          # tsc -b && vite build -> frontend/dist
```

Vitest runs in jsdom with globals enabled; `src/setupTests.ts` loads jest-dom matchers.

Before suggesting a commit, run the full CI sequence locally:
`npm run lint && npm run format:check && npm run typecheck && npm run test:run && npm run build`.

Dataset, from `data/` (not part of CI; see `data/README.md`):

```sh
npm install
npm run build          # node build.ts: downloads pinned sources to .cache/, writes frontend/public/data/
npm run typecheck      # tsc --noEmit
```

Regenerating should leave `git status` clean unless the script or sources changed.

Backend, from `backend/` (Java 25; `.\mvnw.cmd` in PowerShell, `./mvnw` in Git Bash):

```sh
./mvnw spring-boot:run   # http://localhost:8080/api/health; Vite proxies /api to it
                         # mail it sends: http://localhost:8025 (Mailpit)
./mvnw verify            # compile, test, package, Spotless check (what CI runs)
./mvnw spotless:apply    # format Java (google-java-format)
./mvnw test -Dtest=HealthEndpointTests   # one test class
```

## CI

`.github/workflows/ci.yml` has three jobs to check a change (the third, `site`, starts the built images), and `deploy` (`deploy/CLAUDE.md`).
`frontend (lint, typecheck, test)`: `npm ci` → lint → format check → typecheck → `vitest run` → build.
`backend (build, test)`: `./mvnw -B verify`. `main` and `dev` are protected by a ruleset that
requires both checks. Renaming a job breaks its required check. Don't add path filters: a skipped
required check stays pending.

## Gotchas

- `.gitattributes` forces LF line endings. The developer's Git has `core.autocrlf=true`,
  and files with CRLF fail `format:check` locally even though CI passes. If Prettier
  flags a whole file you didn't edit, check its line endings first.
- Prettier only checks `frontend/`, its guides included. Root Markdown files (like this one) can be formatted
  with `npx prettier --config .prettierrc.json --write ../<file>` from `frontend/`. The
  `--config` flag is required: Prettier looks for config from the file's own directory,
  so without it root and `data/` files get Prettier's defaults.
- Don't write files with PowerShell `Set-Content` or `-replace` round trips: they mangle
  UTF-8 (… ✓ ²) and add a BOM. Use the Edit/Write tools, or Python/Node with UTF-8.
- Windows file names ignore case: `island.ts` next to `Island.tsx` is one file to the
  file system, and broke the typecheck. Give a module and a component different names
  (e.g. `islandShape.ts`). After renaming such a file, restart Vite: its module graph
  keeps the old name.
- Stopping a background `npx vite` or `./mvnw spring-boot:run` task leaves the node or
  java process running (and, for the backend, the dev database container). Kill it by
  port (5173, 8080), after checking the process's command line; then
  `docker compose stop` in `backend/` (keeps the data).
- When a test guards a fix, temporarily undo the fix and check that the test fails.
- `backend/mvnw` must be committed as executable, or CI fails with "Permission denied".
  Git on Windows doesn't record it: `git add --chmod=+x backend/mvnw`.

## Workflow

Every feature follows: **issue → branch → plan → build → Marius tests the branch → PR → /code-review →
CI green → merge.** Conventional commits (`feat:`, `fix:`, `chore:`, `ci:`, `docs:`, `test:`).
Never commit directly to `main` or `dev`.

Work goes to `dev`: feature branches start there and their PRs target it; a PR from `dev` to `main` is
a release and deploys. GitHub ignores `Closes #N` in a PR to `dev`: end it with `For #N`, and list
`Closes #N` for every finished issue in the release PR.

- **Who does what:** a cloud thread commits and pushes to its own branch, and opens the PR into `dev` once
  Marius has tested the branch and is happy with it. Merging (merge commit, never squash) and release PRs
  are Marius's. In a session on the laptop Marius does the git and GitHub actions: run only
  read-only ones there unless asked, and give the exact commands and texts to copy.
- One branch and one PR per feature; feedback goes into the same branch.
- PRs follow `.github/pull_request_template.md`.
- **No links to Claude** sessions or project threads in PRs, issues or commits: no `Claude-Session` line, no
  "Requested by" line and no "Generated with Claude Code".
- An open choice of how something looks or behaves for the player is Marius's: show 2 or 3 options with a
  recommendation, as a mock-up outside the game code, and build once one is picked.

## Code review format

When reporting review findings (from `/code-review` or otherwise), group them by
severity, most severe first, with the marker at the start of each finding:

- 🔴 **Critical:** must fix before merge (bugs, broken behavior, wrong docs, security)
- 🟠 **Recommended:** should fix, but not blocking (robustness, maintainability)
- 🔵 **Suggestion:** optional, nice to have (small cleanups, polish)

Each finding: file and line, one-line problem, why it matters, suggested fix. If you
disagree with a finding, say so and why instead of listing it as-is.
