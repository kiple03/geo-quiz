# 0055. Every player's island is on the leaderboards

- **Status:** Partly superseded by [ADR 0063](0063-atlas-leaderboards.md) ("(you)" on your
  own row). Supersedes, in [ADR 0046](0046-fewer-leaderboards.md), that only the player's
  own name has an island on the first page.
- **Date:** 2026-12-22
- **Pictures:** [docs/previews/leaderboard-islands/](../previews/leaderboard-islands/README.md)

## Context

Every player has an island, grown from their name (ADR 0018), but on the leaderboards only your own
was shown, so nobody saw anyone else's.

## Decision

- Every row of a board has the player's island before the name, and so has the player in 1st on
  the first page.
- The top three have it larger, above their name on the hills. On the hill itself (the other place
  tried) it was small, and a lilac island got lost on a lilac hill.
- Your own row is still marked by the highlighter and "(you)".

## Consequences

- Islands are worked out in the browser from the names already on the board: no new data, and
  nothing changes in the API.
- On a phone a long name is cut a little earlier.
