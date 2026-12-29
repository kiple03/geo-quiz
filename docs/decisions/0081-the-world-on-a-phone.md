# 0081. The whole world on a phone, and two shapes after a wrong answer

- **Status:** Accepted. Supersedes, for a round of the whole world on a phone, the view a map starts on of
  [ADR 0043](0043-round-the-world-map.md) and the map's height of [ADR 0036](0036-round-on-one-screen.md); and "the
  shape stays as it is after the answer" of [ADR 0076](0076-outlines.md).
- **Date:** 2026-12-29
- **Issue:** none; Marius's picks after playing the new games

## Context

On a phone the width decides how large the land is. The world was drawn once round, inside the round card's
frame, so about half of the map was Antarctica and empty sea, and Europe a few millimetres wide.

In Outlines a wrong answer told only the right name: what the picked country looks like stayed unknown.
In Find the city's results the km off in total was a third large figure, beside the two that matter most.

## Decision

- **On a phone (up to 560 px wide) a round of the whole world starts on 333° of longitude,** from 125° W round to
  152° W, with hardly any of Antarctica. All 197 countries are in it, Kiribati's dot too, which is at 157° W. The map goes from edge to edge, as high as
  that view, and the feedback is right under it. The land is about 25 % larger in Find the country and Find the
  city, 8 % in Fill the map, which was edge to edge already.
- **The zoom buttons are side by side at the bottom, in the sea south of Africa:** in the corner they covered
  Central America.
- **On a low screen the map is lower,** so that "Next" is never below the screen.
- **Zoomed out it still shows the whole world,** and the map can be dragged round it as before.
- **Rounds with territories, region rounds and wider screens are as they were:** some territories are
  outside the view.
- **After a wrong answer in "Name the outline" the sheet has both shapes side by side,** each with its name, also for a typed
  country. Both fill their half: as before, nothing tells which country is larger.
- **Find the city's km in total is a sum under the km of the list.** It still counts in the best.

Rejected: half the world filling the frame (the Americas or East Asia always outside); the picked shape small in a corner,
or on top of the asked one; the km under the large figures.

## Consequences

- Anchorage, Fairbanks, Whitehorse and Papeete are outside Find the city's first view: the player drags to them.
- The query for a phone is in `map/phoneWorld.ts`, and again in `FillScreen.css`.
