# Backend (ADR 0010)

Packages are by feature. Requirements and commands are in [README.md](README.md). `spring-boot:run` and the tests
need Docker running.

## Endpoints

- Every one lives under `/api`: `web/ApiPathConfig` adds it, so controllers map paths without it. Keep the browser on
  one origin (no CORS).
- `security/SecurityConfig` denies every endpoint unless listed there as public: a new public one goes in that list.
- A new public or costly endpoint needs a rate limit of its own (below).
- Every POST, PUT and DELETE needs the CSRF token (`XSRF-TOKEN` cookie → `X-XSRF-TOKEN` header, ADR 0011).
- Errors are problem details (`web/ApiExceptionHandler`). Fields the server checks itself throw
  `web/InvalidFieldsException`: 400 with `errors`, like Bean Validation.

## Database

- PostgreSQL 18, Flyway, Spring Data JDBC; no H2, no JPA. Never edit an applied migration; add a new `V<n>__*.sql`
  that leaves the version before it working (`deploy/CLAUDE.md`).
- Read a query with `.list()`: its `.stream()` keeps the connection until closed, which took the site down once.
  `ConnectionLeakCheck` fails the tests for it.
- Every `@SpringBootTest` imports `TestcontainersConfiguration`.

## Sessions and accounts

- Read the player by `@AuthenticationPrincipal AccountUser user` and `user.id()`, never by username: a deleted
  account's name can be registered again (ADR 0016).
- A login starts a new session and ends the old one (`auth/SessionLogin`), never `changeSessionId`. Whatever is put
  in a session must stay serializable, as sessions are in the database (ADRs 0033, 0045).
- `security/SessionAccountFilter` ends a session whose account is gone or whose password changed since
  (`users.password_version`). A write that races a deletion throws `AccountGoneException` (401).
- Change `users` rows with SQL updates of just the columns that change, never by saving a whole `User`.
- A transaction that changes an account and its tokens locks the `users` row first (`AccountTokens.lockAccount`),
  then the tokens. Hash a new password before the transaction (`AccountService.encode`), and make links with the account
  locked.
- Tokens are stored as a hash only, and are used once. `users.email` holds only a confirmed address.
- Changes on `/account/*` ask for the password again (`requirePassword`).
- The public endpoints (`auth/PasswordResetController`) never tell whether an account or address exists: a reset
  request always answers 202, its mail limit refuses silently, and the work is done after the answer
  (`account/BackgroundWork`; in tests at once), so the time doesn't tell either.
- Rules for new names and passwords (`account/UsernameRules`, `PasswordRules`, ADR 0065) never apply at a login. Words no
  new name may have are in `account/UsernameWords` (ADR 0066): clear cases only, never a place or a common name.
- `deploy/names.sh hide NAME` on the server hides a player. They must not notice, so they get the places they would
  have; others get the same 404 as for an unknown name.

## Mail (ADR 0017)

- Links start with `geoquiz.mail.site-url`, never the request's Host. No addresses in the log.
- Dev inbox: http://localhost:8025. Tests get `RecordingMailer`; only `SmtpMailerTests` sends real mail.

## Results

- The server scores a round itself (right = the answer is the asked country's id), sums its time from the
  answers, and checks it against `countries.json`, which the Maven build copies from `frontend/public/data/`
  (ADRs 0012, 0026). The rules are in `round/RoundRules`, `fill/FillRules`, `area/AreaRules`; what rounds and
  the voyage share is `round/AnswerChecks`.
- Saving the same id again saves nothing new. A round over the saving limit is refused, a repeat isn't counted.
- `mine` pages by the last row's id (`?before=`), never by offset, so something saved meanwhile never repeats a row.
- Rounds saved before V9 count as with territories; rounds without them may not ask about one (ADR 0027).
- In a `type` round an answer may be null and carries `typed`, which no other round may.
- Bests: highest share right, then most questions, then time in tenths, then first saved. Fill the map: fewest
  missed, then time.

## Leaderboards (ADRs 0014, 0046, 0054, 0063)

- Worked out when read, not stored. Each player's best round of `LeaderboardService.QUESTIONS`, without territories, at
  least 0.5 s per question: score, then tenths of a second (as shown; ties share a rank), then first saved. Top 20, plus
  the player's own entry.
- Only regions with at least 10 places asked have a board. Fill the map's count only games whose `total` is the
  region's size today.
- `/place` tells the rank a round would have. It takes the browser's word, as nothing is stored.

## Progress (ADRs 0057, 0064)

- Worked out from the saved rounds when read. `progress/Steps` is the rule: a right answer is a step on, a miss changes
  nothing, so a country never goes back. `GlobeGame` says which modes count on which globe, or on none (`OFF_GLOBE`), and
  throws for a mode it doesn't list.

## Players' pages (ADR 0060)

- `PlayerService.PlayerPage` is all that anyone may know of a player. `PlayerApiTests` lists its fields, and the privacy
  page says them.

## The Daily voyage (ADR 0068)

- Nothing about today's country before its round is done, nor about a day to come, ever (`VoyageApiTests`).
- `VoyagePack` is the format and its checks, `VoyagePacks` reads the folder (`docs/voyage.md`) and opens days by date in
  Oslo. `dev-voyage` is a made-up week without a `start`, which only `geoquiz.voyage.try-out` allows.
- `Streaks` (pure) works out days in a row and days off.

## Totals per day (ADR 0070)

- `stats/DailyCounts` counts visits and games finished logged out, in memory, saved every minute to
  `daily_counts`. Only numbers, never anything about who: the privacy page promises it.
- A visit is `GET /api/session?visit=true`, asked once when the site opens. A logged-out game is counted
  by the `/place` endpoints and by `POST /api/voyage/round` unless `?again=true`. Saved games and accounts
  are counted from their own tables.
- The statistics page (ADR 0071): `GET /api/statistics` is only for the admin's account
  (`geoquiz.admin.account-id`, set by `deploy/admin.sh`; empty: nobody). Anyone else gets the 404 of an
  unknown address. A new kind of game with a table of its own goes in `StatisticsService.GAMES`.
- A to Z (ADR 0077) keeps a row per letter, not per game, so `POST /api/letters/games` counts its games, logged in
  or not. Its results are on no leaderboard, so the server takes the browser's word for them.
- Find the city (ADR 0078) keeps a row per region and level: the best, scored here from the guesses. `POST
/api/cities/games` counts its games in the same way. `CityLevel` holds the levels' distances, as `cityRules.ts` does.
- Overland (ADR 0080) keeps the best per length. `OverlandService` makes the journey again from the countries named to score
  it, so keep `Borders` and `JourneyLength` in step with `game/overland/routes.ts`. `POST /api/overland/games` counts its games.

## Rate limits (ADR 0015)

- `security/RequestLimitFilter` takes every request (but health checks and the voyage's pictures) from one roomy limit,
  before any database work (ADR 0053). The rest are for single endpoints, in `RateLimits`, with numbers in
  `geoquiz.rate-limits.*`.
- Take the address from `ClientAddress.of(request)`; never read `X-Forwarded-For` yourself.
- Controllers call `take(...)` before the work, and `giveBack(...)` when the request doesn't count (a successful
  login, a server error).
- Reset and confirmation mail never share a bucket. The reset and recipient limits refuse silently, the others visibly.
- `src/test/resources/config/application.properties` raises them for all tests; `RateLimitApiTests` sets small ones and
  calls `RateLimits.reset()` before each test.
- In dev the real limits apply, all from one address (e.g. 5 new accounts an hour). A restart resets them.

## Tests

- MockMvc tests log in with `@WithAccount` (it saves a real account), not `@WithMockUser`.
- Cookies and CSRF are tested over real HTTP (`auth/BrowserClient`), not MockMvc.
