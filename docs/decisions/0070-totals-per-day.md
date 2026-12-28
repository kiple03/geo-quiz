# 0070. Totals per day instead of visitor tracking

- **Status:** Accepted
- **Date:** 2026-12-27
- **Issue:** #182

## Context

The owner wants to follow how many visits the site has, how many players register and how many games are
played. The database knows the accounts and the games saved with one, but nothing counted visits, and games
finished logged out are not saved. The privacy page promised "no visitor statistics".

## Decision

- **Count numbers, not visitors.** Table `daily_counts` (V14) has a day (Oslo), what was counted and how
  many. No address, browser, page, time of day or player, and no cookie or other mark in the browser, so
  it can't tell one person from another, now or later.
- **Counted from requests the game makes anyway**, so there is no request, script or third party for it:
  - a visit is `GET /api/session?visit=true`, which the site asks once when it opens. The same call after
    logging out, or asked again while the first may still be answered, has no `visit`.
  - a game finished logged out is the question for the place it would have (`/api/leaderboards/*/place`),
    or the voyage's round sent (`POST /api/voyage/round`). A browser sends a logged-out voyage again on
    every visit that day; from the second time it says `?again=true`, and it isn't counted.
- **Games and accounts of logged-in players are not counted here**: `users`, `rounds`, `fill_results`,
  `area_results` and `voyage_rounds` already say so, also for the time before this.
- **In memory, saved every minute** and when the server stops (`stats/DailyCounts`): a visit never waits
  for the database, and many at once are one update.
- The privacy page says what is counted, and that it is kept for good.

Rejected: a ready-made counter (GoatCounter, Plausible), which knows nothing of players and games, needs a
script on the site and hands visitors' addresses to someone else; counting from the server's logs, which are
kept for safety only and hold addresses; telling people apart by a daily hash of the address, which is
personal data for a number that isn't needed.

## Consequences

- **Positive:** No consent question, no cost, and almost no load.
- **Negative:** Visits are page loads: a reload is one more. The numbers are close, not exact: anyone can
  call the API (within its rate limits), results shown again after a reload (not with Back) are counted again, and a round
  finished logged out and then saved by logging in is in both numbers.
- Logged-out games on no board are missing: with territories, several regions, and "Find it" in States and
  counties. So is a Fill the map game with nothing found.
- A deleted account takes its games out of the totals of days gone by.
- A private page that shows the numbers comes later.
