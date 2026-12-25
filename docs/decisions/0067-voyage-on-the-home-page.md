# 0067. The Daily voyage on the home page

- **Status:** Accepted. Supersedes in part [ADR 0058](0058-discoveries-and-header-buttons.md)
  (the red ribbon on the home page's book) and [ADR 0040](0040-page-polish.md) (the first
  game on a phone's first screen).
- **Date:** 2026-12-25
- **Issue:** #109

## Context

The Daily voyage needs a way in that a player sees every day, says at a glance whether today's
round is still to be played, and doesn't give away today's country. The home page has a title card, the
region book and the games; the book's red ribbon to Discoveries hangs where something under the book
would go.

## Decision

- **A painted strip is folded out from under the region book**, a little narrower than it. All of it is
  one link to `/voyage`; the round is started there.
  - Before the round: the last countries, then bare paper with a "?". Its foot is red, with "Daily
    voyage", the days in a row and an arrow. Nothing of today's country is loaded.
  - After it: today's country, and a paper foot with the score and the hours and minutes left.
  - Days in a row are left out at none. If the voyage can't be had, the strip is paper and still leads
    to its page.
- **The ribbon goes.** The counts under the book's globe are the link to Discoveries instead; logged out,
  "Start your globe" is in the same place, and "Your discoveries" where the counts can't be had. All are
  left out when the API can't be reached.
- **Where the title card stands beside the book** (from 68rem) the voyage's journal lies beside the strip
  with the latest stamp on a slip of paper, or alone before the first one. It has no words, and opens the
  journal.
- The strip keeps the day's colours at night, as the voyage's page does.

Rejected: a framed painting and the journal alone as the way in; a foot like a map's margin, in leather or
as a nameplate; the ribbon at the top of the book.

## Consequences

- **Positive:** The day's round is seen on every visit, and Discoveries is told by the player's own
  numbers.
- **Negative:** On a phone the games start further down: only their heading is on the first screen.
  The paintings add 220 to 310 kB to the first visit of the home page; the real voyage should have a
  smaller cut of them for the strip.
