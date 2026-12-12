# Backend

Spring Boot API for the features that need a server: accounts, saved scores and
leaderboards (Phase 4). The stack and its reasons are in
[ADR 0010](../docs/decisions/0010-backend-stack.md), accounts and login in
[ADR 0011](../docs/decisions/0011-accounts-and-authentication.md), saved rounds in
[ADR 0012](../docs/decisions/0012-saved-rounds.md). Country data is not served here; the
frontend loads it as static files ([ADR 0001](../docs/decisions/0001-static-data-first.md)).
The build copies `frontend/public/data/countries.json` onto the classpath, to check saved
rounds against it.

## Requirements

- Java 25 (e.g. Eclipse Temurin). Maven comes with the wrapper: use `./mvnw` (Git Bash,
  macOS, Linux) or `.\mvnw.cmd` (PowerShell).
- Docker (e.g. Docker Desktop), running. The app needs it for its dev database and the
  tests for theirs.

## Commands

Run from `backend/`:

```sh
./mvnw spring-boot:run    # starts the dev database too; http://localhost:8080/api/health
./mvnw test               # tests only (each test context starts its own Postgres)
./mvnw verify             # compile, test, package, formatting check (what CI runs)
./mvnw spotless:apply     # format the Java code
./mvnw clean verify       # same as verify, from scratch
docker compose stop       # stop the dev database (keeps its data)
docker compose down -v    # delete the dev database and its data
```

## Database

PostgreSQL 18. `./mvnw spring-boot:run` starts it from `compose.yaml` (through
`spring-boot-docker-compose`) and connects to it, so there is nothing to configure. It
listens on `127.0.0.1:5432` (database, user and password `geoquiz`), so stop any other
Postgres on that port first. Its data is kept in the Docker volume
`backend_postgres-data`.

The schema is created by Flyway migrations in `src/main/resources/db/migration`, run on
startup. Never edit a migration that has been applied; add a new `V<n>__*.sql`. Tests
run against a real Postgres in Docker (Testcontainers, `TestcontainersConfiguration`),
never H2.

## API

Every endpoint is under `/api`: `web/ApiPathConfig` adds the prefix to each
`@RestController`, so a controller maps `/scores` and is served at `/api/scores`.

| Endpoint                  | Does                                                      |
| ------------------------- | --------------------------------------------------------- |
| `GET /api/health`         | `UP` when the app and its database are up                 |
| `GET /api/health/{group}` | Probes for hosting: `liveness`, `readiness`               |
| `GET /api/session`        | `{ "user": { "username" } }` or `{ "user": null }`        |
| `POST /api/auth/register` | `{ username, password }`: creates the account, logs in    |
| `POST /api/auth/login`    | `{ username, password }`: logs in (username ignores case) |
| `POST /api/auth/logout`   | Ends the session                                          |
| `POST /api/rounds`        | Saves a finished round (login); the server scores it      |
| `GET /api/rounds/mine`    | The player's rounds (login), newest first, 20 per page    |

This is only the start of the list: CLAUDE.md and the ADRs describe the rest (bests,
leaderboards, account, email and password reset).

Login uses a session cookie; sessions are stored in the database, so a restart keeps
players logged in ([ADR 0033](../docs/decisions/0033-hosting.md)). Every POST needs the CSRF token: read the `XSRF-TOKEN`
cookie (set by `GET /api/session`) and send it back in the `X-XSRF-TOKEN` header. Every
endpoint needs a login unless `security/SecurityConfig` lists it as public. Errors are
[problem details](https://www.rfc-editor.org/rfc/rfc9457) (`application/problem+json`),
with invalid fields under `errors`; 503 means the database is unreachable (try again
later), 500 a bug. The rules and their reasons are in ADR 0011.

## Hosted

The hosted backend runs with the `prod` profile (`application-prod.properties`), which
takes the database, domain and mail settings from the environment. See
[docs/hosting.md](../docs/hosting.md).

## With the frontend

Start the backend, then `npm run dev` in `frontend/`. Vite forwards every request under
`/api` to `http://localhost:8080`, so the app calls `/api/...` on its own origin
(`http://localhost:5173/api/session`), with no CORS setup, and the cookies work as on
any single site.

## Layout

| Path                                        | Contents                                        |
| ------------------------------------------- | ----------------------------------------------- |
| `pom.xml`                                   | Dependencies, Java version, Spotless            |
| `compose.yaml`                              | The dev database                                |
| `src/main/java/io/github/kiple03/geoquiz`   | `account/` users, `auth/` endpoints, `round/`   |
|                                             | saved rounds, `security/`, `web/` the `/api`    |
|                                             | prefix and error responses                      |
| `src/main/resources/application.properties` | Settings (`/api`, exposed endpoints, sessions)  |
| `src/main/resources/db/migration`           | Flyway migrations (the schema)                  |
| `src/test/java/...`                         | Tests (JUnit 5; MockMvc, or real HTTP for auth) |
