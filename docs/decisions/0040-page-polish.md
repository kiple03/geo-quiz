# 0040. Page polish: a header that stays, boxes that glide, a leaderboard slip, the place a round would have

- **Status:** Partly superseded by [ADR 0063](0063-atlas-leaderboards.md) (the leaderboards'
  slip and rules). Supersedes "one page on phones" of
  [ADR 0028](0028-region-book-key-and-globe.md), and adds a public call to
  [ADR 0014](0014-leaderboards.md).
- **Date:** 2026-12-17

## Context

Playing the hosted site showed small things that got in the way: the header scrolled out of
reach on long pages (issue #99), pages jumped when a setting or a form changed their height
(#100), the games started below the first screen (#101), the player's island was lost among
the page's contour lines (#102), a phone showed the leaderboard's filters instead of the
board (#103), and a logged-out player had no idea what saving a round was worth (#106).

## Decision

### The header stays, except where the page is the point

It is sticky everywhere but on the home page, whose title card is the heading, and in a round,
which is sized to one screen (ADR 0036). It isn't on screens under 30rem high either, such as a
phone held sideways. `scroll-padding-top` keeps whatever is focused or scrolled to below it.

### Nothing snaps: keep the height, or glide

First choice, a height that doesn't change: the start screen keeps room for its longest
description, "Answer by" stays as a row for a game with one method, and the last board stays,
dimmed and out of reach, while the next one loads. Where the height must change (a form
opening, an error, a note), `ui/Glide` animates it in 220 ms. One observer serves all of them,
so a box round a gliding one follows it. With animations off it is a plain box.

### Home: the same book, and a way to the games

On a larger screen the book keeps its size and shape: a lower one looked pressed flat. A
"Choose a game" button on the title card goes to the games instead. On a phone the card is low
and the book is a small open one, key and globe side by side, so the first game shows on the
first screen. The counts per region are left out there, but still read to screen readers.

### The leaderboard's choices fold into a slip on a phone

The slip names the board, and unfolds to the choices; it stays open while choosing, as a
board is often several choices away. The rules move below the board.

### The place a round would have

`GET /api/leaderboards/{modeId}/place` takes a board, a score and a time, and answers the rank
such a round would have, or null if it is too fast to rank. The results show it to a logged-out
player next to "Log in or register".

- It trusts the browser's score and time, unlike saving, because nothing is stored and only
  the sender sees the answer. Saving still checks and scores the round itself.
- It shares the leaderboards' rate limit: the query costs the same.
- A round on no board, or a server that can't say, leaves the old sentence.

## Considered

- **A header that hides while scrolling down:** one more thing that moves, and the header is
  only 64px high.
- **A lower book on every screen:** the games would show sooner, but it no longer looked like
  a book.
- **Filters in one scrolling row, or selects:** the first hides choices off the edge, the second
  looks like the browser, not the atlas.
- **Sending the whole round to find its place:** the server could check it, but that is a lot of
  work for a sentence nobody else sees.

## Consequences

- A new part that appears or grows goes in a `Glide`, or gets a reserved height.
- `useNarrow` is for a phone's different parts or order; a different look stays in CSS.
- A logged-out player can ask for the place of a made-up round. It tells them nothing the
  public boards don't.
