# 0069. States and counties

- **Status:** Accepted
- **Date:** 2026-12-27
- **Issue:** #174

## Context

A game about the parts of a country: the 15 counties of Norway and the 50 states of the US first, more
countries later. It should play like the games on countries, but not fill their leaderboards, and the map
drew only the world (backlog item 2): one projection, two copies side by side, one id per country.

## Decision

- **A game of its own, "States and counties", in a group "Other modes"**: one tile on the home page, one
  start page (`/games/states-and-counties`), where the player picks the country and the game. Norway comes
  first everywhere. It isn't in the mode registry or in `homeTiles`, so nothing that lists the countries'
  games (the mountains, the regions, the players' pages) sees it.
- **Two games:** Find it, like "Find the country" but asking every county or state once, not ten, and Fill
  the map, normal only. Each goes through the whole country, as there are few enough. They are the same
  screens, engine and map as the countries': a county is handed to them as a `Country` (`asCountry`),
  on its own map. Find it has a mode per country (`find-county`, `find-state`), so a round left in one is
  never gone on with in the other. Territories, regions, flags, capitals and hard maps don't exist here.
- **Fill the map colours what is found** in four tints, neighbours apart, with the names lettered on the
  map where they fit, and lists what is found by name, newest first.
- **The maps** (`frontend/src/map/planes.ts`) are Lambert's equal-area conic, one per country, so shapes and
  sizes are true. `getMapGeometry` takes the projection from the topology (`plane`); such a map has one
  copy, its own zoom memory, and no finer detail files. Alaska and Hawaii are maps of their own in framed
  boxes: over the corner of a wide map, under it on a phone, beside it when it is low. Each keeps its own
  scale, and doesn't zoom. A miss across two maps tells the distance on the globe, without a line.
- **The data** is a file per country (`public/data/areas/`), loaded when the game is opened: about 90 KB
  each. Norway's counties are Kartverket's of 2024 (CC BY 4.0, credited in the footer), as Natural Earth
  still has the 19 old ones; the US is Natural Earth's. Washington, D.C. is drawn, but isn't a state, so it
  is never asked about.
- **Names count as in the other games** ([ADR 0039](0039-names-that-count-and-nearby-options.md)), and the
  Sámi and Kven names of the northern counties too. Now also `ø` typed as `o` and `æ` as `ae`, in every game.
- **Saved apart:** table `area_results` (V13), endpoints `/api/area-results/*`, checked by the same rules as
  the countries' rounds and maps. It counts for no globe and no player's page. My scores has a line and a page.
- **One leaderboard**, Fill the map: most found, then the time, with Norway or the United States chosen on
  it. On the leaderboards' first page it is a card with signposts under "Other modes", with no mountain;
  the whole list has hills like the others, and no regions.

Rejected: a board per game and country (too many boards); a mode per country in the registry (the ids would
turn up in every list of the countries' games); Alaska and Hawaii drawn in their true place (the other 48
would be tiny); the found ones as shapes in a list; US capitals, for now.

## Consequences

- **Positive:** Another country is a file, a projection and a row of words, and an entry in the backend's
  `AreaData`. The map can draw any part of the world.
- **Negative:** Two more small copies of the countries' queries in the backend, for a table of its own.
- A county that changes means new data; maps saved with another number of counties are off the leaderboard,
  as after a region changes ([ADR 0054](0054-fill-the-map-boards.md)).
