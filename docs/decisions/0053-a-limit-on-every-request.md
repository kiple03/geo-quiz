# 0053. One roomy rate limit on every API request

- **Status:** Accepted. Supersedes "Not limited" in [ADR 0015](0015-rate-limiting.md).
- **Date:** 2026-12-22

## Context

ADR 0015 limits the endpoints that are costly or can be guessed at, and leaves the rest open: the
session, logging out, and a player's own account and rounds. Fill the map (ADR 0047) added a save
that works out a place on the board also for a game saved before.

## Decision

- **Every API request takes a token from one limit by client address**, 600 a minute
  (`geoquiz.rate-limits.requests.*`), keyed like the other address limits. The limits of ADR 0015
  stay as they are, on top of it.
- **Roomy on purpose.** A player needs a few requests a minute: the session on opening a page, and
  a save or a place and the bests around a round. A class of 30 behind one address stays far below.
- **A filter before Spring Session** (`security/RequestLimitFilter`), so a refused request does no
  database work. The answer is the same 429 problem detail with `Retry-After`.
- **Health checks don't count** (`/api/health/**`): Caddy asks every second, and so does Docker.
- **Sending a saved Fill the map game again** costs a leaderboard token for its place, as for rounds
  (ADR 0022). Without one the answer is still 200, without the place, so a phone that sends a game
  again after losing its connection always learns that it is saved.

## Consequences

- **Positive:** A new endpoint is never without a limit, though a costly one still needs its own.
- **Negative:** Very many players behind one address share the 600. While it is empty the site
  shows them as logged out, and the games go on as they do without the server.
