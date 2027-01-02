# 0067. The Daily voyage on the home page

- **Status:** Accepted. Supersedes in part [ADR 0058](0058-discoveries-and-header-buttons.md)
  (the red ribbon on the home page's book) and [ADR 0040](0040-page-polish.md) (the first
  game on a phone's first screen). Superseded in part by [ADR 0088](0088-a-lantern-for-the-days-in-a-row.md)
  (the days in a row).
- **Date:** 2026-12-26
- **Issue:** #109

## Context

The Daily voyage needs a way in that a player sees every day, says at a glance whether today's
round is still to be played, and doesn't give away today's country. The home page has a title card, the
region book and the games; the book's red ribbon to Discoveries hangs where something under the book
would go.

## Decision

- **A painting in a frame of its own stands between the title card and the region book**, in a double
  frame like the card's. All of it is one link to `/voyage`; the round is started there.
  - Before the round: the last countries, then mist (or a Sunday's danger). Its foot is red, with "Daily
    voyage", the days in a row and an arrow. Nothing of today's country is loaded.
  - After it: today's country, and a paper foot with the score and the hours and minutes left.
  - Days in a row are left out at none. If the voyage can't be had, it is bare paper and still leads
    to its page.
- Without a voyage the home page has no place for it. Until the server has said so, what comes after the title
  isn't seen (1.5 s at most), so nothing moves; the browser remembers the answer, "none" only for that day.
- **The ribbon goes.** The counts under the book's globe are the link to Discoveries instead; logged out,
  "Start your globe" is in the same place, and "Your discoveries" where the counts can't be had. All are
  left out when the API can't be reached.
- **Where the title card stands beside the book** (from 68rem) the painting is under the card, and the two
  together are as tall as the book. The card gives up its scale bar.
- The painting keeps its colours at night, as on the voyage's page; after the round the foot is dark then.

Rejected: a strip folded out from under the book, with the journal and the latest stamp beside it (built and
tried first: the voyage should stand by itself); the same frame below the book; a part of its own with a
heading; the journal alone as the way in; a foot like a map's margin, in leather or
as a nameplate; the ribbon at the top of the book.

## Consequences

- **Positive:** The day's round is seen on every visit, and Discoveries is told by the player's own
  numbers.
- **Negative:** On a phone the games start further down: only their heading is on the first screen.
  The paintings add 220 to 310 kB to the first visit of the home page; the real voyage should have a
  smaller cut of them for the home page.
