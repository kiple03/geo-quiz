# 0075. The leaderboard of States and counties is for finding

- **Status:** Accepted
- **Date:** 2026-12-28
- **Supersedes:** in part [0069](0069-states-and-counties.md) (the leaderboard, the first game, the name
  "Find it")

## Context

"States and counties" has two games and one leaderboard, which was for Fill the map. The owner wants the
leaderboard to be for finding the places instead, wants that game to be the first one on the start page, and
finds the name "Find it" odd.

## Decision

- **The one leaderboard ranks finding:** each player's best round per country, by most right, then the time,
  as the countries' boards. A round faster than half a second per question is saved but not ranked. Rounds
  saved before count too. Maps are on no leaderboard; they are still saved, and in My scores.
- **Finding is first**, and what a link without `game` opens; Fill the map is `?game=fill`.
- **The name follows the country:** "Find the county" and "Find the state", like "Find the country".
- **The leaderboard says so:** on its card and its own page the game ranked is the title, with "States and
  counties" small over it.
- The API keeps its paths and the board's shape. `/leaderboards/states-and-counties/place` takes `game`; for a
  map it only counts the game ([ADR 0070](0070-totals-per-day.md)) and gives no rank, so only the country is
  sent, as the privacy page says. Rounds of finding
  finished logged out are now counted as well.

Rejected: a board for each game (the owner wants one); "Find on the map" for both countries.

## Consequences

- **Positive:** No migration.
- **Negative:** Places players had with a map are gone from the leaderboard. An old link to Fill the map
  without `game` now opens finding, also in a tab that had a map open during the release.
