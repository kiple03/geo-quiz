# Paper Globe

A browser-based geography quiz game. Players are tested on countries: where they are on
the map, their capitals and their flags.

Country data is generated ahead of time and shipped as JSON alongside the app, so the
game itself needs no server ([ADR 0001](docs/decisions/0001-static-data-first.md)). A
Spring Boot backend has the accounts, saved scores and leaderboards
([ADR 0010](docs/decisions/0010-backend-stack.md)).

## How to play

Pick a game mode in the menu, and optionally one or more regions (Europe, Africa, ...).
Each round has 10 questions, and the results list every question with your answers.

| Mode                 | Question           | You answer by                         |
| -------------------- | ------------------ | ------------------------------------- |
| **Find the country** | A country is named | Clicking it on the world map          |
| **Name the capital** | A country is named | Picking its capital from four options |
| **Whose capital?**   | A capital is named | Picking its country from four options |
| **Name the flag**    | A flag is shown    | Picking its country from four options |
| **Pick the flag**    | A country is named | Picking its flag from four options    |

The map can be zoomed and dragged, and tiny countries get markers. Every mode can be
played with the keyboard: on the map, the arrow keys move from country to country
and Enter answers; in the other modes, press 1 to 4.

Playing never needs an account. With the backend running, players can register and log
in (a username and a password; an email address is optional) from the header
([ADR 0011](docs/decisions/0011-accounts-and-authentication.md)). A logged-in player's
rounds are saved when they finish. **My scores** shows the best round in each game, a
record sheet per game (regions by answer method) and every round played. The server
works out each score from the answers, and a round's time leaves out the time an answer
is shown ([ADRs 0012](docs/decisions/0012-saved-rounds.md),
[0026](docs/decisions/0026-settings-page-and-answering-time.md)). Theme, animations and
speedrun are on the settings page, kept in the browser. Without the backend, the account links
are hidden and the game works as before.

## Roadmap

| Phase | Scope                                                                 | Status  |
| ----- | --------------------------------------------------------------------- | ------- |
| 1     | Country dataset and world map geometry (`data/`)                      | Done    |
| 2     | First playable map quiz, main menu, modular game structure            | Done    |
| 3     | Capital and flag modes; map polish (zoom, markers for tiny countries) | Done    |
| 4     | Spring Boot backend: accounts, saved scores, leaderboards             | Done    |
| 5     | Hosting ([docs/hosting.md](docs/hosting.md))                          | Started |

## Repository layout

| Path              | Contents                                                              |
| ----------------- | --------------------------------------------------------------------- |
| `frontend/`       | Vite + React + TypeScript app (ESLint, Prettier, Vitest)              |
| `data/`           | Script that generates the country data and map (see `data/README.md`) |
| `backend/`        | Spring Boot API (see `backend/README.md`)                             |
| `deploy/`         | Containers, server setup, deploy and backup scripts                   |
| `docs/hosting.md` | How the site is hosted, set up and restored                           |
| `docs/decisions/` | Architecture Decision Records (ADRs)                                  |

The frontend is built to grow: game modes are plugins in a registry, and one round
engine runs every mode. See [ADR 0003](docs/decisions/0003-frontend-structure.md).

## Running locally

Requires Node.js 24 (see `.nvmrc`; run `nvm use` if you use nvm).

```sh
cd frontend
npm install
npm run dev        # http://localhost:5173
```

Other useful commands, run from `frontend/`:

```sh
npm run lint          # ESLint
npm run typecheck     # TypeScript
npm run format        # Prettier (write)
npm run format:check  # Prettier (check only)
npm test              # Vitest, watch mode
npm run test:run      # Vitest, single run
npm run build         # Production build to frontend/dist
```

The backend needs Java 25 and Docker (for its database). Run `./mvnw spring-boot:run` in
`backend/` (PowerShell: `.\mvnw.cmd spring-boot:run`); the dev server forwards `/api` to
it, which turns on the account links. See [backend/README.md](backend/README.md).
