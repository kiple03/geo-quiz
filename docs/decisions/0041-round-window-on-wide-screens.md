# 0041. Capital and flag rounds are a window in the middle of a wide screen

- **Status:** Accepted. Changes the wide layout of capital and flag rounds in
  [ADR 0018](0018-design-system-atlas-page.md), [ADR 0025](0025-inset-and-results-maps.md) and
  [ADR 0036](0036-round-on-one-screen.md), and the picture options of
  [ADR 0007](0007-multiple-choice-and-datasets-per-mode.md).
- **Date:** 2026-12-17

## Context

On laptops and monitors these rounds crowded into the top left of a card as wide as the page.
The flags stopped at 30rem, which left an empty strip before the globe; the capital games
ended early, with the rest of the screen empty below them. The answers ended higher than the
globe, and a long name took a second line, so the card's size changed from question to
question.

## Decision

On a wide screen (all but an upright phone or small tablet and a phone on its side):

- **The round is a window in the middle of the page**, both ways, up to about 64rem wide. It
  doesn't fill a large monitor. Its heading stays at its top left corner.
- **Two equal halves, answers and globe, that start and end level.** Their height is what the
  screen leaves, up to 26.5rem; their width follows from it, so that two flags fill a half.
  All of it is worked out in CSS from that one height (`--half-height`, `game.css`).
- **What is in the left half:** the four flags two by two; the capital games' four answers in
  one column; "Name the flag" has the flag above its answers; a typed answer is in the middle
  of the height, or under the flag.
- **The feedback and Next share one reserved row** under both halves.
- **The name asked about stays on one line**, smaller the longer it is (`--name-letters`), so
  the window has one size for the whole round.
- **The line under the map is left out.** The map ends level with the answers, and the feedback
  says the same.

Pictures as options lose their box: a flag stands on the paper with its number on the corner.
Once answered the right one has a solid green outline and ✓, a wrong pick a dashed red one and
✗, and the others fade. The button is still the whole cell, the name's line included. This
goes for every screen and for the start screen's example; on phones the number sits mostly
beside the flag, which is too small to cover.

## Consequences

- "Find the country" keeps its layout: a map needs all the room there is.
- A new mode with an inset gets the window without doing anything, if its answers are
  `.choices` or `.typed-answer`; another kind of answer needs a place in the grid.
- What is above and below the halves is a fixed sum (`--window-rest`): a part added to the
  round must be added there, or the round no longer fits on a low screen.
