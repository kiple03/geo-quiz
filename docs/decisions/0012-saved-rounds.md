# 0012. Saved rounds: every answer stored, score computed by the server

- **Status:** Accepted. Listing a player's rounds (`GET /api/rounds/mine`, the last 50)
  is superseded by [ADR 0013](0013-paged-rounds-and-bests.md): pages of 20, and bests.
  A round is also saved with its answer method, and a typed answer is matched to a
  country by the client, not the server ([ADR 0022](0022-answer-methods.md)). A round's
  time is how long its questions were asked, not `finishedAt - startedAt`
  ([ADR 0026](0026-settings-page-and-answering-time.md)).
- **Date:** 2026-12-03

## Context

Phase 4 lets a logged-in player keep their results ([ADR 0011](0011-accounts-and-authentication.md)
added the accounts), and leaderboards come next. The frontend already produces a
`RoundResult` at the end of every round: the config (mode id, regions), every answer with
its time, the score and the total ([ADR 0003](0003-frontend-structure.md)).

What shapes the choices:

- **Playing stays anonymous and static** ([ADR 0001](0001-static-data-first.md)). The
  client picks the questions from the static country data; the server is not involved
  until the round is over. A round is only sent if the player is logged in.
- **The client can't be trusted, but can't be fully checked either.** Anyone can send
  any request with their session cookie.
- **Every mode today has the same rule:** an answer is right exactly when it is the id of
  the country asked about (`answer === question.targetId`), in all five modes.

## Decision

### Store every answer, not just the score

- **Table `rounds`:** one row per saved round: the player, the mode id, the regions, the
  score and total, when it started and finished (client clock) and when it was saved
  (server clock).
- **Table `round_answers`:** one row per question, in order: the country asked about,
  the answer, whether it was right, and when it was answered.
- About ten small rows per round. They let the server compute the score itself, and keep
  the data for later features (the countries a player misses most, reviewing a round).
- Multiple-choice `options` are not stored: they only matter for replaying a round, and
  can be added later.
- Rows belong to the account (`ON DELETE CASCADE`), ready for account deletion.

### The server computes what it can, and checks the rest

The request carries the answers, not the score: the server marks each answer right or
wrong with the rule above and counts the score. A future mode with a different rule
(e.g. typing a name) needs that rule on the backend too.

The server reads the generated country data (`frontend/public/data/countries.json`,
copied onto the classpath by the Maven build; ADR 0001 allows reading it) and refuses a
round (400, with the invalid fields) when:

- the mode id is not one of the known modes (a list in the backend, kept in step with
  the frontend's `registry.ts`);
- a region is not a `Country.region` value, or is listed twice;
- there are no answers or more than 300 (more than there are countries);
- a country asked about or an answer is not a country id, a country is asked twice, or
  it is outside the chosen regions;
- the times are out of order (start, each answer, finish), the round lasts more than 7
  days, or it finished more than a day after the server's clock.

Mode-specific pools (e.g. capital modes only ask about countries with a capital) are not
checked: they would duplicate each mode's code in Java, for little gain.

**What this does not stop:** a modified client that picks its own questions and answers
them all correctly passes every check. Only server-issued rounds would stop that, and
they would make every round depend on the server, against ADR 0001. For a personal
project this is the right trade-off; the leaderboard ADR can revisit it.

**Client clocks can be wrong**, so the times a client sends are only checked for order
and length. The server's `saved_at` is the trusted time: lists are ordered by it, and
time-based leaderboards should use it.

### Sending a round twice saves it once

The client gives each round a random UUID. It is unique per player
(`unique (user_id, client_round_id)`): sending the same id again returns the round
already saved, with 200 instead of 201, and ignores the new body. A retry after a
timeout that did reach the server, or React running an effect twice, cannot save a
round twice.

### API

Both need a login (401 otherwise, ADR 0011); POST needs the CSRF header. Times are
ISO-8601 strings (`2026-12-03T10:15:30.123Z`). Error status codes are as in ADR 0011.

| Endpoint               | Success                                                 |
| ---------------------- | ------------------------------------------------------- |
| `POST /api/rounds`     | 201 the round summary (200 if that id is saved already) |
| `GET /api/rounds/mine` | 200 `{ rounds: [summary, ...] }`                        |

`POST /api/rounds` takes
`{ id, modeId, regions, startedAt, finishedAt, answers: [{ targetId, answer, answeredAt }] }`;
fields it doesn't know (e.g. a `score`) are ignored. A round summary is `{ id, modeId, regions, score, total, startedAt, finishedAt, savedAt }`,
where `id` is the client's UUID (the database id is never shown). `GET /api/rounds/mine`
returns the player's last 50 rounds, newest saved first, without their answers; paging
and per-mode bests can come later.

Called `/rounds`, not `/scores`: what is stored is the whole round. Leaderboards get
their own endpoints.

## Consequences

- **Positive:** Saved scores can't be inflated by editing a number in the request, and
  the stored answers allow later statistics without a new migration. Saving is safe to
  retry. Anonymous play and the static data are unchanged.
- **Negative:** The backend build now reads a file from `frontend/` (the Docker image of
  the hosting PR must include it), and adding a mode means adding its id to the backend.
  A determined cheater can still post perfect rounds. Each round costs about eleven rows.
- **Follow-up:** Save a round played while logged out, after logging in from its results
  screen (keep it in `sessionStorage` until then). Paging and per-mode bests for a
  player's rounds. Leaderboards, which decide how far to trust these scores.
