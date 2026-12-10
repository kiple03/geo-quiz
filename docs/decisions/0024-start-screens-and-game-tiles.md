# 0024. Start screens at their own route, and games grouped in tiles

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

[ADR 0018](0018-design-system-atlas-page.md) (Screens) gives every game a start screen,
where the description and the choices move off the home page, and puts the two
directions of a question on one home tile (backlog item 7). The answer method is a round
setting, chosen there ([ADRs 0022](0022-answer-methods.md) and
[0023](0023-typed-answers.md)). How to fit that into the code was left open:

- `/play/:modeId` starts a round as soon as it opens. The login return of a kept round
  (ADR 0012), "Play again", shared round links and the header's leaderboard link all
  depend on that.
- The registry lists modes, one card each; a tile needs a group, a tint, a picture and
  its modes, and a description has to follow the answer method.
- The flag games' "specimen" shows a sample question; the other games' corner globe
  faces the region, which needs the world map for games that don't otherwise load it.

## Decision

### The start screen is `/games/:modeId`; rounds stay at `/play/:modeId`

A tile opens its first mode's start screen with the home page's region:
`/games/capital?region=europe`. The rows (Question, Answer by) change the URL in
place, as the round settings always have (ADR 0006): the Question row moves between a
tile's modes (`/games/capital` ↔ `/games/capital-country`), keeping the answer method
where the other mode offers it. "Start the round" goes to `/play/:modeId` with the same
search params. Every link to a round works as before; links that invite the player to
play (the empty leaderboard's "Play …") go to the start screen. The start screen is a
game page: calm, no contour paper.

### The region is chosen in one place: the home page

Choosing the region on both the home page and the start screen was one choice in two
places. The home page keeps it; the start screen shows it ("Asia · Change"), and
"Change" (like "Back to the atlas") goes back to the home page with the region kept.

### Tiles group the modes (`game/modes/tiles.ts`)

A `GameTile` has a title, a group (its home page heading), a tint, a picture, its start
screen's layout (globe tinting countries, globe marking capitals, or specimen) and its
modes. The modes and their ids don't change, so URLs, saved rounds and boards don't
either. A mode's `description` becomes `descriptions`, one per answer method it offers.
Tests check that every mode is on exactly one tile and that neighbouring tiles never
share a tint.

### Bests on the home page and the start screens

Logged in, both read `GET /api/rounds/mine/bests` (`usePlayerBests`). The start screen
shows the best for exactly its settings (`bestFor`); a home tile shows the best over its
modes and methods in the region chosen on the home page (`bestAmong`), so the tiles
change with the region book. Logged out, or if the bests can't be loaded, the line is
left out: playing never needs the API.

### The specimen is the game's own view

The flag games' sample question is the mode's `Play` component with a question the mode
builds for the chosen settings (seeded per region), `inert` and hidden from screen
readers (the description says the same in words). It always looks like the game, and
needs no list of sample countries, so it doesn't depend on which countries a round can
ask about (backlog item 10).

### The globe

The start screen's globe draws the world map's shapes, thinned to a point per degree and
cached, in an orthographic projection facing the region. (It turned to a newly chosen
region while the start screen had its own region chips; with the region chosen on the
home page only, it no longer turns.) It loads the `world` dataset like the map game, after the page shows:
the outline and graticule are there at once. Each region has a hand-picked `centre`.

### The region book

The preview's region chips and legend became one thing: an old atlas
(`screens/home/RegionBook`), with a slip for each region on top. The slips are the
region's radio buttons (a fieldset "Region"; the world's slip says "World", its name stays
"Whole world"). Picking one turns a leaf, forwards or back by the slips' order. A region
fills one page with a hand-drawn sketch of its outline only (its countries merged, drawn
with Rough.js, framed by the region's `frame`), and the other page has its name, inked on
a marker swipe, and how many countries it has; the whole world spans both pages. Each
region has its own tint (`Region.tint`; the world's is `WORLD_TINT`), so `index.css`
gains `--tint-amber` and `--tint-sky`.

### Tile pictures follow the region

A tile's picture is a kind (`map`, `capital`, `flags`) drawn for the chosen region from
a sample country per region (`screens/home/tileSamples.ts`, tested to be in its region
with a flag and a capital): the map tile hatches the country among its neighbours with a
pin, the capitals tile marks the region's capitals on a graticule and names one, the
flags tile fans three of the region's flags.

### Turkey is in Europe

The data gives each country one region (Natural Earth via REST Countries), and a round's
pool is the countries of its regions. Turkey, which the source puts in Asia, is moved to
Europe in `data/build.ts` (`REGION_OVERRIDES`), as geography quizzes usually ask it
there. Russia stays in Europe. A country in two regions, or splitting the Americas, would
change the regions the boards are keyed by, so it is left for later.

### The home page from the preview

Besides what ADR 0018 lists, the home page keeps the preview's scale bar, hand-drawn tile borders (Rough.js, already used by the highlighter), and
water: the home page's contour paper fills its lowest ground as sea and lakes
(`ContourPaper water`). Other pages keep paper without water for now.

## Consequences

- **Positive:** No link to a round changed. A new game is a mode plus a tile entry; a new
  kind of game is a new group. The start screen and the specimen follow every mode,
  method and region without extra code.
- **Negative:** One more step before a round (the start screen); a shared `/play` link
  still skips it. Changing the region means going back to the home page. The home page
  loads the world map (cached) for the book and the tile pictures. The capital and flag games' start screens load the world map (268 KB,
  cached) for the globe. A specimen is a real `Play`, so a `Play` must never add global
  listeners or take focus itself (it doesn't today: `RoundView` moves focus).
- **Follow-up:** The user wants to rework some pages' backgrounds later (backlog item
  12), and to look at splitting the Americas (backlog item 13).
