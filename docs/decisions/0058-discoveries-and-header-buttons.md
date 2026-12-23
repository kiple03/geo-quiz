# 0058. Discoveries, and header buttons that lead back

- **Status:** Accepted. Supersedes in part [ADR 0051](0051-region-choice-and-intro.md) (the "?", the
  intro's last card, its place on low screens), [ADR 0052](0052-ways-back-between-pages.md) (an
  unfinished round is never gone back to) and [ADR 0057](0057-my-page-and-the-progress-globe.md) (the
  name "My page" and its place in the account menu).
- **Date:** 2026-12-23
- **Issue:** #107
- **Pictures:** [docs/previews/header-intro/](../previews/header-intro/README.md)

## Context

Testing the first build of the player's globe showed that it was hard to find: it was called "My
page", in the menu under the player's name. The intro didn't say what an account is good for, its
"?" looked plain, and after a look at the settings there was no quick way back.

## Decision

- **The page is called "Discoveries"**, with a link of its own in the header: a globe on its stand
  and the name, on phones and small tablets the globe alone. The account menu keeps Account and Log
  out. Its two tabs and their addresses stay.
- **A red ribbon** on the home page's book leads there too: "Your discoveries", or logged out
  "Start your globe", which leads to log in. It hangs in line with the book's globe. Like the header's link it is left out when the API can't be reached.
- **The intro's button is a folded map** with a question mark, in the header of the home page only:
  the intro is about that page (ADR 0051 had it on every page). It is in the top right corner, so
  the other links are at the same place on every page; narrower screens keep its place free.
- **The intro's last card, logged out, is "Keep your scores"**, about the whole row of links, with
  "Log in" beside "Start exploring". Logged in it stays "Good to know".
- **On a phone held sideways** the first card is smaller and lies over the globe, so all the regions
  stay in sight.
- **A header button pressed again on its page leads back** to where the player was, by the browser's
  Back, else to the atlas. This goes for Discoveries, Leaderboard and Settings, not
  for Log in, Register and the player's name.
  - The rules are those of the line above the heading (ADR 0052), but a round or map left unfinished
    is gone back to as well while it still waits. That line leaves it to the strip.
  - On a page below (a single leaderboard, a game's scores) the first press leads to the first page,
    the next one on out. The two tabs of Discoveries count as one page.
  - The button looks as before, with the bar under it. Screen readers hear where it leads.
- **The folded map has the bar while the intro is open**, and closes it at every step.

Rejected: a cross on the button of the open page (the bar is enough), and the names "Logbook" and "My
globe".

## Consequences

- **Positive:** The globe is one click away from everywhere, and a look at another page is undone
  with the button that began it.
- **Negative:** The header is fuller: its name shrinks to the globe from 720px down, and the narrowest
  phones have smaller targets (28px wide).
