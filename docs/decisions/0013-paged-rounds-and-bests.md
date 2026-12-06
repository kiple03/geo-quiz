# 0013. A player's rounds: paged by round, and a best round per mode

- **Status:** Accepted. One best per mode is superseded by one per mode, answer method
  and regions, ranked by score then time ([ADR 0022](0022-answer-methods.md)).
- **Date:** 2026-12-03

## Context

[ADR 0012](0012-saved-rounds.md) made `GET /api/rounds/mine` return a player's last 50
rounds, `{ rounds: [...] }`, and left paging and per-mode bests for later. "My scores"
could not show older rounds, nor what a player's best result in each mode is.

What shapes the choices:

- **Rounds keep arriving.** A player can finish a round in another tab while paging
  through their list.
- **Rounds differ in size and regions.** Most have 10 questions, but a small region or
  a mode with a smaller pool can give fewer, and a player can choose any regions.
- **Leaderboards come next** and will need their own idea of a best round; this one is
  only about the player's own list.

## Decision

### Paging by round, not by offset

`GET /api/rounds/mine?before=<roundId>` returns `{ rounds, next }`: at most 20 rounds,
newest saved first, after the round `before` (none: the first page). `next` is the id
of the page's last round when there are more, else `null`.

- Rounds are ordered by `(saved_at, id)`, both descending; `id` breaks ties between
  rounds saved at the same moment. A page continues after the cursor round's place in
  that order, so a round saved meanwhile never pushes a round onto the next page twice
  (an offset would). The index `(user_id, saved_at DESC, id DESC)` serves it.
- The cursor is the round's client id, already public; the database id stays hidden.
- A `before` that isn't a UUID, or isn't one of the player's rounds, is a 400 with
  `errors.before`.
- The server fixes the page size; there is no `limit` parameter.

### A best round per mode

`GET /api/rounds/mine/bests` returns `{ bests: [{ modeId, played, best }] }`: one entry
per mode the player saved a round in, with how many rounds they saved in it and the
best one (a round summary). Best means, in order:

1. the highest share right (`score / total`);
2. then the most questions;
3. then the shortest time (`finished_at - started_at`, client clock: it only breaks
   ties, and ADR 0012 already accepts that a client can lie);
4. then the first saved, so a tie keeps the round that reached it first.

One best per mode, not per mode and regions: the table stays short (one row per mode),
and the best round shows its regions. A perfect round on a small region counts as much
as one on the whole world; for a player's own list that is acceptable.

"My scores" shows the bests above the list, and loads more rounds with "Show more".

## Consequences

- **Positive:** A player can see every round they saved, with no repeats or gaps while
  they page, and their best result per mode.
- **Negative:** The response of `GET /api/rounds/mine` changed shape (`next` added, 20
  instead of 50 rounds); the frontend and backend change together. The "best" rule is
  ours alone; leaderboards may need a different one.
- **Follow-up:** Leaderboards (ADR 0014) decide their own ranking and how far to trust
  client scores.
