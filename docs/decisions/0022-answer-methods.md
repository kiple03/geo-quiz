# 0022. Answer methods: saved with a round, part of a board's key and of a player's bests

- **Status:** Accepted
- **Date:** 2026-12-06

## Context

[ADR 0018](0018-design-system-atlas-page.md) makes the answer method a round setting, not
a mode: clicking the map or typing the name in the map game; picking from four or typing
in the capital and flag games. Each method is a different game for scoring: typing a
name is harder than picking it from four. The new screens also need more from the API:
a player's best for exactly the settings on a start screen, "New best" and the round's
place on its board on the results screen, and a record sheet of regions by methods on
My scores.

Until now a round was a mode and its regions ([ADR 0012](0012-saved-rounds.md)), a
player had one best per mode ([ADR 0013](0013-paged-rounds-and-bests.md)), and a board
was a mode and a region ([ADR 0014](0014-leaderboards.md)).

What shapes the choices:

- **The server scores every round** (ADR 0012): an answer is right exactly when it is
  the id of the country asked about. A typed answer is text, not an id.
- **Typed answers will get more lenient**: exact spelling first (case and extra spaces
  ignored, accents count), spelling help and other names later (backlog item 9).
- **The client can't be trusted anyway** (ADRs 0012, 0014): a modified client can send a
  perfect round whatever the server checks.
- **Few rounds per player**: a player's whole list is small enough to summarize in one
  query.

## Decision

### The methods, per mode

`click`, `pick` and `type`, called `method` in the API. Each mode offers some, the first
being its default:

| Mode              | Methods     |
| ----------------- | ----------- |
| `map-click`       | click, type |
| `capital`         | pick, type  |
| `capital-country` | pick, type  |
| `flag-name`       | pick, type  |
| `flag-pick`       | pick        |

The backend lists them in `round/GameModes`, the frontend in each mode's
`answerMethods`; a backend test reads the frontend's list and compares.

### A round is saved with its method

`POST /api/rounds` takes a `method` (400 with `errors.method` when the mode doesn't offer
it), and every round summary shows it. Migration V7 adds `rounds.answer_method` and gives
existing rounds today's method: `click` for the map game, `pick` for the others.

### Typed answers: the client matches, the server keeps the rule

The client turns the typed text into the country it names, by the rules of the day, and
sends that country's id as `answer`, or `null` when the text names no country. It also
sends the text as `typed` (at most 100 characters), which is stored with the answer for
later features (the spellings players get wrong, backlog item 9). The server's rule is
unchanged: right exactly when `answer` is the country asked about; a `null` answer is
wrong.

- `answer` may be `null` only in a `type` round; `typed` is required in a `type` round
  and refused in the others.
- The server doesn't check that `typed` names `answer`. Matching in Java too would
  duplicate every rule backlog item 9 adds, and would stop nothing a modified client
  can't already do (ADR 0012).
- `typed` is never shown to other players.

This supersedes ADR 0012's "a future mode with a different rule (e.g. typing a name)
needs that rule on the backend too" for typed answers.

### Boards: mode, method and region

A board is a mode, one of its methods, and the whole world or one region:
`GET /api/leaderboards/{modeId}?method=<method>&region=<region>`. `method` is required
(400 with `errors.method` if missing or not the mode's); the board echoes it. Every
other rule of ADR 0014 (which rounds count, ranking, ties, hiding) is unchanged. The
frontend's `/leaderboard/:modeId` falls back to the mode's default method.

### A player's bests: one per mode, method and regions

`GET /api/rounds/mine/bests` returns `{ bests: [{ modeId, method, regions, played,
perfect, best }] }`: one entry per exact set of settings the player saved a round with,
with the number of rounds (`played`), how many of them were all right (`perfect`) and
the best one. Best means, as the boards rank: the highest score, then the shortest time
in tenths of a second (as shown), then the first saved. Settings with fewer than 10
countries can give rounds of different lengths, so the share right comes first and the
most questions next (ADR 0013's rule); for every other setting that is the score.

This replaces ADR 0013's one best per mode. The frontend works out the rest from the
list: the best for a start screen's settings, a game's best and round count, a game's
record sheet, and the totals (rounds, games tried, perfect rounds).

### A player's rounds of one game

`GET /api/rounds/mine?mode=<modeId>&before=<roundId>` pages through one game's rounds,
in the same order and page size as ADR 0013. Without `mode`, all rounds as before.

### The round's place on its board

`POST /api/rounds` (the 201 and the 200 of a repeat) also returns `place`: where the
player stands on the board this round could be on, now:
`{ region, rank, players, thisRound }` (`players`: how many are on the board,
`thisRound`: whether this round is the player's entry). `null` when the round is on no
board (several regions, not 10 questions, faster than the floor). A hidden player gets
the place they would have, so they are not told they are hidden (ADR 0014). A new round's
place is covered by the saving limit (ADR 0015). A repeat is answered without that limit
(ADR 0015), so its place costs a token of the leaderboard limit, by address, like a
board request; without one the repeat is answered with `place: null`.

### The account page line

`GET /api/account` also returns `createdAt` and `roundsSaved`, for "playing since 12
October · 140 rounds saved".

### Rate limits

No new buckets: the new reads need a login and only read the player's own rounds, like
the existing `mine` and `bests` (ADR 0015 limits public and costly endpoints). Working
out a place is one board query: under the saving limit for a new round, under the
leaderboard limit for a repeat.

## Consequences

- **Positive:** Typing and picking are ranked apart, existing rounds keep their place on
  the boards they were on, and the answer check can grow (spelling help, other names)
  without a backend change. One `bests` list serves the start screens, the results and
  My scores.
- **Negative:** Request and response shapes change on both sides at once (`method`
  everywhere, `bests` per settings). A modified client can mark any typed text right,
  as it could already send any answer. A third list to keep in step between frontend
  and backend (the methods per mode), checked by a test.
- **Follow-up:** Typing in the UI (its own issue): the method in the URL, the text field,
  and the matching rules. If a method's rounds aren't comparable across modes later
  (e.g. timed typing), it gets its own ADR.
