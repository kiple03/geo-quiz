# 0076. Outlines: a country from its shape alone

- **Status:** Accepted
- **Date:** 2026-12-28
- **Issue:** #119
- **Supersedes:** in part [0044](0044-fill-the-map.md) (the home page's groups)

## Context

A game about knowing a country by its shape. The map's own shapes are made for a map: a small country has too few
points to fill a screen, and a country's far parts would make the rest of it tiny.

## Decision

- **Two questions on one tile**, like Flags: "Name the outline" (four names, or typing) and "Pick the outline" (four
  shapes). Regions, territories, ten questions and wrong options from nearby work as in the other games.
- **Only the shape, in solid ink on plain, whiter paper, north up.** No scale and no globe: every shape is as large, so the player
  can't tell a large country from a small one, and wrong options may be of any size. This replaces the scale bar and the
  globe that the issue asked for. The shape stays after the answer; the map comes with the results, whose log
  shows the shapes.
- **Shapes of its own**, made by `data/outlines.ts` in `outlines/shapes.json` (about 144 KB gzipped, loaded only by this
  game), and the six on the home tile in `tiles.json` (7 KB), so the home page doesn't load the rest. On the tile
  the shape is shaded like an engraving: solid ink stood out from the tiles beside it.
  - Most come from Natural Earth's 1:10m, as fine as the zoomed-in map. 29 small countries and most territories come from
    OpenStreetMap (ODbL, credited in the footer): Natural Earth is too coarse for them.
  - A part is left out when it is far from the rest: more than 35% of the size of what is kept, and more than 180 km. So
    France has no French Guiana. If that leaves less than 80% of the land, it is an island group and all
    is shown. The United States has a limit of its own, as Alaska is near by that rule.
  - Seven island groups would be dots: each of their islands is drawn larger, in its place.
  - Nauru and nine territories have no good shape in either source and aren't in the game (`NO_OUTLINE`).
- **It counts on no globe** ([0057](0057-my-page-and-the-progress-globe.md)): the globe keeps its three maps. The server
  answers a saved round with `globe: null`, and the results don't mention it.
- **One leaderboard**, for the main way to play: naming the outline by picking from four, for the world and each region,
  with a mountain of its own and lighthouses as its picture. The other ways to play count for the player's own bests only
  (`ranked` on the frontend's modes, `RANKED` in the backend's `GameModes`). The owner wants this for new games in
  general: one leaderboard at most, not one for every question and answer method.
- **A main game.** The home page has five, for what there is to know of a country: where it is, all of them on the map,
  its capital, its flag and its outline. They stand together under "Main games", which replaces "Map modes" and "Capitals
  and flags"; other games go under "Other modes". On a phone the first is as wide as the page and the others stand two by two.

Rejected: OpenStreetMap for every country (its coasts are cut and its borders drawn otherwise than on our maps, and it is
much larger), and finer shapes on the maps too, which every player would download.

## Consequences

- **Positive:** Any later game that needs a country's shape close up can use the same file.
- **Negative:** The data build has another source, a package of 168 MB, from 2017. A border that has changed since is only
  right where Natural Earth draws it.
