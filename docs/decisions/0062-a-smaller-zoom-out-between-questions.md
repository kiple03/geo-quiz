# 0062. A smaller zoom out between questions

- **Status:** Accepted. Supersedes the rule of
  [ADR 0037](0037-small-countries-on-the-map.md) that every question starts on the region's view.
- **Date:** 2026-12-24
- **Issue:** #162

## Context

Every map question began with the map gliding all the way back to the region's view. On a phone,
where most countries need a close zoom, a fast round went in and out by ten times or more at every
question, and slid sideways back to the middle as well.

A playable draft had today's zoom and three calmer ones, stopping at 1.5, 2 and 3 times the region's
view. Marius chose 1.5.

## Decision

- **The next question zooms out to at most 1.5 times the region's (or the world's) view,** round the
  place the player was looking at. A map zoomed in less than that keeps its zoom.
- **In a region round the view stays within the region's view.** The whole world has no sides.
- **It never depends on the country asked,** which would tell where it is.
- The move takes 400 ms instead of 300.
- The first question, and one shown when a round comes back on screen, start on the region's view.
  The reset button and the 0 key still go all the way there.

## Consequences

- On the world map the next country is outside the view about one time in five (worked out over all
  pairs of countries): the player drags or zooms out. At 2 times it was one in three, at 3 more than
  half.
- In a round of naming the marked country, the map then moves on to the country, as before.
