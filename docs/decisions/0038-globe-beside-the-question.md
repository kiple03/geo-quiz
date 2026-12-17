# 0038. A globe beside the question, and a map to explore after it

- **Status:** Accepted
- **Date:** 2026-12-17

## Context

Capital and flag questions have a map beside them ([ADR 0018](0018-design-system-atlas-page.md),
[ADR 0025](0025-inset-and-results-maps.md)): the round's area while asking, then a quick glide to
the country. Playing with it showed:

- While asking, the map did nothing, and the whole world in it was too small to look at.
- The glide began at once and was over in 0.8 s, so it was hard to see where it went. Players
  wanted to zoom and move the map to find out, and couldn't.
- After a miss it showed only the right country, not where the one they picked is.

## Decision

### A globe while asking

The frame shows a globe. Each question it turns for 8 seconds, slower and slower, and rests: on
a region's centre, or 40 degrees further on the whole world. It turns the same way whatever the
answer is. An empty chart with a compass was the other option; it gave nothing back for its room.

### After the answer

1. The globe turns to the country (0.9 s) and shows it for a moment.
2. The flat map takes over at the same size and glides in (1.3 s).
3. After a miss the globe and the map go to the country picked first (red, dashed), then across to
   the right one, pulling back on the way. It pulses three times, softly.

For the rest of the round only the countries asked stay marked, on both, as on the map game's map:
green for found, red for missed. The one picked by mistake doesn't. A typed answer that names no
country goes straight to the right one.

With speedrun on, a right answer skips the globe's turn: the round goes on after a second, so
the flat map comes at once and glides in faster (0.6 s).

### The player's hand

Once answered, the map zooms and moves by wheel, drag, pinch and buttons, with the map game's
speed and deepest zoom. Taking hold of it, also while the globe turns, stops whatever is moving.
While asking it can't be moved, so the page scrolls over it as anywhere else. With speedrun on,
taking hold of the map keeps the question until Next.

"Next" has the focus from the start, so nobody waits for any of this. With animations off the
globe stands still and the map is at the country at once.

### What it costs

Turning a globe redraws every country. d3-geo worked out the globe's edge for each of them, which
took most of a frame: now only shapes on the edge go through it (`landPath`, `graticulePath`), and
a frame takes about 2 ms instead of 7.5 on the developer's computer. The slow turn is drawn 30
times a second at most and stops; nothing is drawn under the flat map. In Chrome with the
processor slowed 4 times the slow turn keeps its pace and the flat map its 60 frames a second;
the quick turn to the answer gets about 38, and slowed 6 times about 25.

## Consequences

- Supersedes the inset map of ADR 0018 and its glide in ADR 0025. The map is still drawn once per
  round, outside `Play`.
- The zoom is d3-zoom on its own small hook (`useInsetZoom`), as `useMapZoom` works in the map's
  units and remembers the last view. They share the wheel, the limits and `ZoomButtons`.
- The home page's and start screens' globes are drawn by the same, faster code.
- The map now has buttons, so only its pictures are hidden from screen readers.
