# 0042. Finer map shapes from 1:10m, loaded country by country when the map is zoomed in

- **Status:** Accepted. Changes the geometry source and the simplification of
  [ADR 0002](0002-map-click-core-mode.md) and [ADR 0004](0004-map-zoom-and-markers.md)
  (`SIMPLIFY_PERCENT`, the 100 KB budget, `MAX_ZOOM`).
- **Date:** 2026-12-18

## Context

The map is Natural Earth 1:50m with 30% of its points (92 kB gzipped, 31,600 points). Zoomed in,
small places are hard to make out (issue #108): Singapore has 9 points and no Malaysian coast
across a strait, Malta is one blob, most of the Cyclades are missing and the rest are triangles,
the Maldives are a handful of points. All of 1:50m would not help: 229 kB, and Singapore would
still have 9 points.

At the deepest zoom one screen pixel is about 1 km on every screen ([ADR 0004](0004-map-zoom-and-markers.md):
`DEEPEST_PIXELS_PER_UNIT`). Natural Earth 1:10m is drawn for maps of a few km per pixel, so it
has what that zoom can show, and the shapes the issue asks for.

Measured on 2026-12-17 and 2026-12-18, gzipped:

- 1:10m with everything kept: about 910 kB at today's quantization.
- 1:10m simplified by each country's size (mapshaper `-simplify variable`): 155–413 kB, but the
  coast beside a small country stays rough (Malaysia beside Singapore), and large countries get
  rougher than today. One tolerance everywhere avoids both.
- 1:10m with one distance tolerance (Douglas–Peucker) for the whole world: 125 m 1.4 MB,
  250 m 1.1 MB, 500 m 842 kB. Split per country the median is about 2 kB; the largest are
  Canada, Russia, the United States, Antarctica, Greenland and Indonesia (50–190 kB).
- 1:10m simplified to today's size (Visvalingam, 7 km): 87 kB, 25,000 points. It looks like
  today's map up to 8× the whole-world view; at 16× both are angular.
- Dragging the map at the deepest zoom with the processor slowed 4×, with the whole world's fine
  shapes on the page at once: still 60 frames a second in the median, every tenth frame 33 ms in
  Norway and the Aegean, the worst 83 ms (250 m) and 133 ms (125 m). Today's map: worst 50 ms.

Previews of six places (Singapore, Malta, the Aegean, southern Norway, the Caribbean, the
Maldives) today and with 1:10m, on a phone and a laptop, are in issue #108.

## Decision

### Two kinds of shapes, both from 1:10m

- **The map** (`world.topo.json`, loaded as today): Natural Earth 1:10m admin-0 (`v5.1.2`, the
  same repository), simplified to about today's size (Visvalingam, 7 km, but at most a twentieth
  of a shape's own size, so a microstate keeps its form). About 110 kB, 27,000 points. It
  replaces 1:50m; `SIMPLIFY_PERCENT` goes. Its quantization is 3e5 (a step of about 130 m), not
  1e5: 1:10m draws Vatican City only 110 m across, and a 400 m step erased it.
- **The detail**: the same 1:10m lines with a 125 m tolerance (Douglas–Peucker, intersections
  repaired), one file per country in `public/data/detail/`. A country bigger than 40 kB is cut
  into quarters of its box, and those again while they are too big (nine countries, 53 pieces).
  Each piece's fill reaches 200 m into the next cell, and its coast and borders are a line object
  of their own, made from the same arcs. About 1.7 MB in 294 files. A small index
  (`detail/index.json`) has each file's country and box in degrees, so the map knows which files
  a view needs without loading them.

Both come from the same merged 1:10m shapes in `data/build.ts`, so a coast in the detail lies on
the coast of the map, within its simplification. Nothing jumps when one replaces the other.

### The deepest zoom goes twice as deep, if it stays smooth

`MAX_ZOOM` goes from 32 to 64: about 500 m a pixel at the deepest zoom, Malta 70 px wide on a
laptop, Singapore 80. The 125 m tolerance is a quarter of a pixel there. **This holds only if the
map stays smooth**: dragging at the deepest zoom over southern Norway, the Aegean and the
Caribbean, on a phone's and a laptop's map, with Chrome's processor slowed 4×, and on the
developer's phone, no frame takes over 50 ms. If it doesn't, `MAX_ZOOM` stays 32 and the
tolerance is 250 m.

### When the detail comes

The zooms are counted in screen pixels per map unit, so a phone's map gets its detail where a
laptop's does: 5 to load, 6 to show, 5.5 to go back (about 6.5×, 8× and 7× the whole-world view
on a laptop's map; a region's own view is below all three).

- **Loading** starts from 5 px per unit, for the countries whose box meets the view or half a
  screen around it, also while the map moves; they are turned into paths only once it is still, one file at an
  idle moment, as a large one takes a frame's time. Files stay cached for the visit.
- **Showing**: from 6 px per unit, the countries in view get their detail. Never while a drag, pinch,
  wheel or animated zoom is under way: when it ends, every country in view that has its detail
  gets it at once, or none until the last of their files is there. They **fade in over 200 ms**
  over the map's shapes (at once with animations off), which are then hidden. Below 5.5 px per
  unit the map goes back to its own shapes, so the whole world is never drawn in detail.
- **Pieces** of a cut country are filled without an outline; its coast and borders are drawn as
  lines on top, so no seam shows where the pieces meet. Where its pieces aren't loaded, the
  map's shape is clipped away to the pieces' cells, never drawn over them.
- If a file fails to load, the map keeps its own shapes there. The game never waits for detail.

### Nothing depends on what is drawn

- **Measured on the map's shapes, as now:** which countries are small and get a dot
  ([ADR 0037](0037-small-countries-on-the-map.md)), their breadth and reach, label points, the
  keyboard cursor, the views a round and the inset glide to. The same on every screen and at
  every zoom.
- **"N km off"** is measured on the asked country's detail, loaded while the question is asked
  (a few kB; Canada's pieces about 190 kB). If it isn't there when the answer comes, on the map's
  shape, and that number stays. So it never depends on how far the player zoomed.
- **A click answers the country drawn under it.** That is what the player sees, and below the
  showing zoom the map and the detail differ by less than a pixel. The country is right when it is the one
  asked, as always.
- **Saved rounds** don't change: the server checks country ids against `countries.json`, which
  this doesn't touch.

### Same countries, territories and neutral land

1:10m has 16 shapes 1:50m hasn't. The build names each of them and **fails on any other new
code** (like a shape without metadata today):

- **Merged into the country that has their land in 1:50m:** Akrotiri, Dhekelia and the U.N.
  buffer zone into Cyprus (12 km² of it were Northern Cyprus in 1:50m), Guantanamo into Cuba,
  Baikonur into Kazakhstan, Bir Tawil into Sudan, the Southern Patagonian Ice Field and Brazilian
  Island into Argentina.
- **Neutral land, never asked about** (they were sea in 1:50m): Gibraltar, the U.S. Minor
  Outlying Islands, the Spratly Islands, Clipperton, the Coral Sea Islands, Bajo Nuevo, Serranilla
  and Scarborough Reef. Gibraltar and the U.S. islands have metadata, so without this they would
  become new territories.

The build also fails if the places in `countries.json` change (ids, regions, `isCountry`) unless
run with `ALLOW_NEW_PLACES=1`. The countries that get a dot stay the same. `CAPITALS_OFF_MAP` goes:
Pitcairn Island and Grand Turk are in 1:10m.

### For other maps

The detail is plain lon/lat, not tied to our flat map. `map/detail.ts` loads what a box
needs and gives GeoJSON features per country, cached for the visit, and the whole of one country
(`countryDetail(id)`). The globe of issue #107 and the outlines of issue #119 take their shapes
from there. The capital and flag rounds' map ([ADR 0038](0038-globe-beside-the-question.md),
[ADR 0041](0041-round-window-on-wide-screens.md)) uses the same rules and code: it loads the
asked country's detail while asking, the rest of its view during the answer's glide, and swaps
everything in view at once when the glide (or the player's gesture) has stopped. Swapping only
the asked and picked countries would leave their borders off their neighbours'. A phone's inset
shows a country about 200 px across, mostly below the showing zoom, so it keeps the map's shapes
there.

## Consequences

- **The drag test passed** (2026-12-18, Chrome's processor slowed 4×, the three places on a
  phone's and a laptop's map, at 8× and the deepest zoom): no long task while the map moves. The
  press that starts a drag takes one frame of 55–70 ms, as it does with the map's shapes alone;
  the swap after the release takes 150–160 ms (about 40 ms unslowed), when the map is still. So
  the deepest zoom is 64.
- **Positive:** Small places have real coasts: straits, islands, atolls, fjords. The start is as
  fast as today, as the map's file is the same size. Coasts beside small countries are as fine as
  theirs.
- **Negative:** About 300 more files to build and serve. The map has two kinds of shapes, and the
  code that swaps them must stay outside gestures, so mistakes show as flicker. Zoomed in on a
  big country's edge, a slow connection may show the map's shapes for a second after the gesture
  ends. The detail is about 1.7 MB in all, but a visit loads only what it looks at. The map's file
  is 18 kB larger than before.
- The home page's globes, tile pictures and the results map keep the map's shapes: they are not
  zoomed in far enough to need more.

Not chosen:

- **Keeping 1:50m for the map.** The same size, but its coasts don't lie on the detail's, so they
  would move at the swap.
- **One detail file, or one per region.** 1.4 MB at once, or about 330 kB for one look at Europe
  (with Russia).
- **Simplifying by each country's size.** Rough coasts beside small countries, rougher large ones.
- **Showing each country's detail as soon as it loads.** The map would fill in piece by piece
  while the player moves it.
