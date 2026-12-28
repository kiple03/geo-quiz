# 0071. A statistics page for an admin account

- **Status:** Accepted
- **Date:** 2026-12-27
- **Issue:** #182

## Context

ADR 0070 counts visits and logged-out games per day; accounts and saved games are in their own tables. The
owner wants to read these numbers, on a phone too, without a tool beside the site.

## Decision

- **A page in the game, `/statistics`**, on `GET /api/statistics`: visits, games finished, new players and
  voyage rounds for 7 days, 4 weeks or a year, each with a curve drawn as a height profile, and the games by
  kind, logged in and logged out.
- **Only for one admin account**, an ordinary account made for it, apart from the one the owner plays with.
  The server knows it by its id in `geoquiz.admin.account-id` (`ADMIN_ACCOUNT_ID`, empty by default: nobody),
  not by its name: a deleted account's name can be registered again. Everyone else gets the 404 of an address
  that doesn't exist, and the "Off the map" page. The session's answer has `admin`, only for the link in the
  menu under the name.
- **Chosen on the server** with `deploy/admin.sh set NAME`, which also hides the account's player page, so its
  name isn't shown anywhere. No page or request can make an account the admin.
- **Numbers only.** The API gives counts per day and never a name or an account, as the privacy page says.
- **Worked out when read**, with a rate limit of its own; nothing new is stored. One answer holds the whole
  year, so changing the period asks for nothing.
- **What isn't known isn't 0.** A curve begins on the first day that was counted: the visits' with
  `daily_counts`, the others' with the first account or count.
- **A year is drawn by the week** (once more than 60 days are known): by the day it is too jagged to read.

Rejected: the owner's own account, whose name is on the leaderboards; roles in the database, which one admin
doesn't need, and which a mistake in a query could give away; a password of its own, one more secret beside a
login that is already there; a mail every week, which can't answer a question.

## Consequences

- **Positive:** No new service, table or login. The page works for the time before it was made.
- **Negative:** The numbers miss what ADR 0070 says they miss. A new kind of game must be added to `GAMES`
  in `frontend/src/screens/statistics/periods.ts` and to `StatisticsService` if it has a table of its own.
- Reading goes through all saved games of a year. With one reader that is fine; an index on `saved_at` can
  come if it gets slow.
