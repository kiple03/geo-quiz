# 0052. Ways back between pages

- **Status:** Accepted. Supersedes "a reload of finished results gives a new round" of
  [ADR 0029](0029-leaving-a-round-and-coming-back.md) and [ADR 0012](0012-saved-rounds.md).
- **Date:** 2026-12-22

## Context

A round left for another page is kept with its clock stopped (ADR 0029), but no page said so or led
back to it. Finished results were lost on Back, which started a new round. The header's name led
home without the region, and most pages had no way back (issue #146).

## Decision

- **A strip under the header** shows the round, or the Fill the map game, left unfinished, with a
  button to go on with it. It is on every page but the play pages, the start page with exactly its
  settings (which offers the same), and log in and register. With both waiting it shows the one left
  last (`keptAt` in both slots). It is part of the header, so it stays at the top where that does.
- **Finished results come back** with Back and on a reload. The last ones are kept in the tab in a
  slot of their own (`game/shownResults.ts`), tied to the history entry they were shown on: opening
  the same address anew starts a new round. The slot notes that they were saved, with their place,
  so they aren't saved twice, and whose they are. A new round drops them.
- **"Leave round"** (Fill the map: "Leave map") is on the title line while playing. It asks nothing,
  as the round is kept, and leads to the game's start page, which has "Go on with the round".
- **One line above a page's heading** leads to where the player came from, else to the page above
  it. `AppShell` follows which page each history entry was opened from, so links carry nothing.
  Going back there is the browser's Back, so the page is as it was left. An unfinished round is never
  named there: the strip leads to it.
- **The region is remembered** in the tab for the way home from pages without one in their URL.
- **"Play this game"** on every board with players and on each game's scores page leads to the game's
  start page.

Rejected: a line at the top of the page instead of the strip (it is only seen at the top), and the
settings opened on top of the round (it helps with one page only).

## Consequences

- **Positive:** No page is a dead end, and nothing is lost by looking at another page.
- **Negative:** Three more things are kept in `sessionStorage`. The header is higher while a round
  waits.
