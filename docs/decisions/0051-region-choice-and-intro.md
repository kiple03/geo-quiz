# 0051. The region on start screens and results, and a short intro

- **Status:** Accepted. Supersedes "the only place the region is chosen" and the title "Key" of
  [ADR 0028](0028-region-book-key-and-globe.md), and the read-only region on the start screen of
  [ADR 0024](0024-start-screens-and-game-tiles.md).
- **Date:** 2026-12-22

## Context

New players didn't see that the book on the home page is a choice: its left page was titled
"Key", like a map's legend. Whoever did find it had to go back to the home page for another
region, from a game's start screen as well as after a round (issue #135).

## Decision

### The book says what it is for

Its title is "Pick a region", which also names the radio group. Nothing else on the page changes.

### The region can be changed where a round starts

`game/RegionPicker` is a row of radio chips, the whole world and the five regions, each with its
swatch from the book. It is

- on every start screen (Fill the map's too), above the sample question and the other choices, with
  the number of places a round of that game can ask there (a flag game leaves some out). It changes the region in the URL, like the other choices.
  A link with several regions checks none; their names stand under the legend.
- on a round's results, above "Play again", as "Region for the next round". "Play again" then starts
  a round there with the same game and settings, and "Back to the atlas" opens at that region.

- at the end of Fill the map, as "Region for the next map", in the same way; it keeps the map
  setting (Normal or Hard).

A round being played has no way to change it: that would end the round.

### An intro on the first visit

The home page is shaded but for one part at a time, with a card about it: the book, the games,
the header's links. "Next" goes on; "Skip" and Escape end it.

- It shows by itself once per browser (`geoquiz.intro` in `localStorage`, on the privacy page),
  so once for today's players too. A "?" in the header shows it again, from every page but a round
  being played.
- The lit part works meanwhile: a region can be picked in the first step, a game opened in the
  second. The rest of the page is `inert`, so the card is a dialog that isn't modal
  (`role="dialog"`, no `showModal()`, which would make the lit part inert too). Focus goes to the
  card, and back to the "?" at the end.
- Its light and card are placed in page coordinates, so they stay on their part as the page
  scrolls. Where the card doesn't fit beside or below its part, it is at the bottom of the screen.
- It follows the animation setting.

## Consequences

- **Positive:** The first thing to do is said in words, and another region is one click away where
  a round starts.
- **Negative:** The region is chosen in three places, which must look and work alike: they share
  `RegionSwatch` and `screens/regionChoice.ts`. The header has one more link, which leaves little
  room on narrow phones.
