# 0043. The map goes all the way round, on the Miller projection

- **Status:** Accepted. Replaces the Equal Earth projection of the map game
  ([ADR 0002](0002-map-click-core-mode.md), [ADR 0006](0006-region-quizzes.md): Oceania's frame
  and its split), and what [ADR 0042](0042-finer-map-shapes.md) says about the map's edge.
- **Date:** 2026-12-20

## Context

The map stops at 180°. Oceania is cut in two there: Samoa and Tonga, next to Fiji, are at the
other end of the map, and a miss across the line can't be drawn. The player should be able to
drag the map round the world, as on a globe.

Equal Earth can't do that: its sides are curved, so copies of the map don't join. Redrawing it
turned, with another meridian in the middle, took 42 ms a frame in the median on the developer's
PC (worst 65 ms). A projection with straight sides needs no redrawing: copies of the same map
side by side join, and dragging only moves them.

Compared in a preview (2026-12-20): Miller, Mercator and Equal Earth. The player's price for
straight sides is the north looking too large: Greenland looks 7× DR Congo on Miller (really
0.9×), and about twice that on Mercator.

## Decision

### Miller, from 85.5° N to 85.5° S

The flat maps (the map game's, the one beside capital and flag questions, the results') use the
Miller projection: `x = λ`, `y = 1.25 ln tan(π/4 + 0.4 φ)`. d3-geo doesn't have it, but it is one
line, and as `x` is the longitude itself no other library is needed. The globes stay as they are.

The map is cut at 85.5° N and 85.5° S: north of all land, and south of the Ross Sea's deepest bay
(85.2° S). That makes it 1.52 times as wide as high, almost the shape of the map's frame on a
laptop. Antarctica's land goes on below the cut, so a tall frame never shows a straight edge
there.

### The world is cut in the Bering Strait, in the data

The map is one world wide and repeated, so somewhere it has a left and a right end. At 180° that
would cut Russia, Fiji and Antarctica, and a shape cut in two shows a hairline where its halves
meet, at some zooms, and an outline along the cut. At **168.6° W** no country's land is cut but
Antarctica's, which every meridian cuts.

So `data/build.ts` joins those three at 180° and writes every part of a country between 168.6° W
and 191.4° E: **longitudes in the map's and the detail's files can be more than 180**. The build
fails if any other shape crosses the cut by more than a degree. Antarctica's two ends overlap a
little when drawn, inland and not at its coast, and the cut gets no outline.

Seen whole, the map runs from the Bering Strait to the Bering Strait, with 11° E in the middle and
Russia in one piece.

### Going round

- **No limit sideways.** Up and down the map stops at its ends, as before. A view is the same
  view one world further on: what is drawn is always brought back to one world, so `x` never
  grows, and the jump can't be seen because the copies are the same.
- **Two copies of the map** lie side by side in the zoomed layer, both ordinary elements (paths
  with `data-id`, dots, rings, hatching), so clicks and marks work on either. The second is
  hidden (`display: none`) while the view doesn't reach it. `<use>` would be one copy, but clicks
  on it don't say which country they hit.
- **Never more than one world across.** Zoomed all the way out, a frame wider than the map (a
  phone on its side) shows the world's full width and less of its height, rather than some
  countries twice. The view then starts on the land between 84° N and 56° S.
- **Only what is in view is laid out** (`map/cull.ts`): shapes out of view are `display: none`,
  on each copy, so the second copy doesn't make zooming slower. Dragging without zooming leaves
  dots, rings and hatching alone, as they only change with the zoom.
  Never a country drawn with its detail: that has islands far outside the shape's bounds
  (Easter Island).
- **The short way.** Every glide (home, back from the last question, to a miss, to the keyboard's
  country, the inset's) goes to the nearest copy of where it is going.
- **Both sides of the cut are neighbours** for dots and crowds, for what a click means, for the
  arrow keys (going right from New Zealand reaches the Americas), the pointed country's picture
  and the detail's files.
- **A miss across 180° has its line**, like every other miss.

### The other maps

The map beside a capital or flag question goes round too: it shares the rules, and Samoa's
neighbours are there when Samoa is the answer. The results map doesn't move; it draws the copies
its frame shows, so an Oceania round is in one piece.

### Oceania's frame crosses 180°

A region's frame may go past 180° (its east is then more than 180). Oceania's goes from 110° E to
155° W instead of stopping at 180°: all 14 of its countries start in view. On a laptop nothing
gets smaller, as the height decides there; on a phone about a twelfth. The territories furthest
east (French Polynesia, Pitcairn) are a short drag away.

## Build plan

1. `data/build.ts`: join at 180°, cut at 168.6° W; regenerate the map and the detail.
2. `map/geometry.ts`: Miller, paths without d3-geo's cutting at 180°; frames past 180°.
3. `useMapZoom` and `useInsetZoom`: no end sideways, views one world apart are the same, the
   nearest copy.
4. `WorldMap`, `InsetMap`, `RoundMap`: the copies.
5. Across the cut: small countries, keyboard, picture, miss line, detail.
6. Tests, the drag test of ADR 0042, the three screen sizes, the developer's phone.

## Measured

The drag and wheel tests of ADR 0042 (production builds, Chrome with its processor slowed 4×, on the
developer's PC), at 1280×650 and 375×640:

- Dragging the whole world, Europe, Oceania, and zoomed in on Norway and Fiji: every frame 17 ms,
  no long task while the map moves. The whole world used to take 33 ms in the median.
- Pressing the mouse button: one task of 50 to 150 ms, before the map moves, as before.
- Zooming with the wheel: 17 ms in the median, and 50 to 67 ms for the slowest tenth on a laptop
  (the old map: 50 to 100).

## Consequences

- **Positive:** The Pacific is a place on the map instead of its edge. No country is cut. Paths
  and frames are simpler: meridians and parallels are straight lines.
- **Negative:** Sizes can't be compared on the map any more: the north looks too large. Who is
  "small" was already measured on the globe (ADR 0037), so the dots stay the same. Each map holds
  its shapes twice. Any code that compares two `x` on the map must think of the copies
  (`map/wrap.ts`).

Not chosen:

- **Mercator.** True shapes when zoomed in, but the north far too large.
- **Equal Earth, redrawn as it turns.** Too slow (above).
- **Cutting at 180° and hiding the seam.** The halves' fills still meet in a hairline.
