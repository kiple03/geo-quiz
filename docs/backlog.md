# Backlog: deferred design items

Changes that are known to be needed for planned features, but are best built together
with the feature itself. They come from the `/code-review high` of the Phase 2 PR (map
quiz), which checked the structure against the roadmap. See also
[ADR 0003](decisions/0003-frontend-structure.md#planned-extensions).

When one of these is picked up, turn it into a GitHub issue and remove it from here.
Zoom and pan, and the view-aware size threshold (items 3 and 4 in ADR 0003's list),
were done in [ADR 0004](decisions/0004-map-zoom-and-markers.md); accessibility of the
map game (item 6) in [ADR 0005](decisions/0005-map-keyboard-and-screen-reader-play.md);
round settings from the URL (item 1 here) in [ADR 0006](decisions/0006-region-quizzes.md);
per-mode datasets (item 3 here) in [ADR 0007](decisions/0007-multiple-choice-and-datasets-per-mode.md);
capital positions (item 8 here) in `data/build.ts` (`capitalPositions`, see `data/README.md`);
reverse pairs on one tile (item 7 here) in [ADR 0024](decisions/0024-start-screens-and-game-tiles.md).
The remaining items keep their numbers, since code comments refer to them.

## 2. Map geometry for any layer and projection

- **Needed for:** subdivision quizzes (US states, Norwegian counties, ...) and region views.
- **Today:** `map/geometry.ts` hardcodes `objects.world`, the Equal Earth projection
  fitted to the whole globe, and a cache keyed only by topology. `parseWorld` and
  `WorldMap` (ocean sphere, "World map" label) assume the world too. `Question.targetId`
  and `GameData` are documented as country ids.
- **Approach:** `getMapGeometry(topology, { object, projection, fitTo })` cached per
  (topology, options); a generic `<GeoMap>` that `WorldMap` wraps; subdivision data as
  its own dataset (an entry in `Datasets`, ADR 0007) with its own id scheme (e.g. `US-CA`). `targetId` is
  already a plain string, and `describeQuestion` / `describeAnswer` let modes name
  non-country targets.
- **Also for Oceania:** the map's edge (180°) splits Oceania, so region rounds start
  with Samoa, Tonga, French Polynesia and others off screen (ADR 0006). A projection
  rotated to the Pacific (e.g. `geoEqualEarth().rotate([-170, 0])`) for that region
  would fix it; the remembered view is in viewBox units, so it must not carry over
  between maps with different projections.

## 9. Typed answers: spelling help and other names

- **Needed for:** the typing answer method, after its first version.
- **First version:** an answer counts only when spelled exactly (decided in the design
  stage).
- **Later:** a setting for spelling help (e.g. close spellings, suggestions), and other
  accepted names: short forms like "UK", "USA", "DR Congo", and spellings without
  special characters like "Cote d'Ivoire". The other names belong in the dataset, made
  by `data/build.ts`, so the frontend and the backend's scoring use the same list.
- **Since the first version** ([ADR 0023](decisions/0023-typed-answers.md)): the rule is
  `game/typing/typedKey.ts`, the names that count are each mode's `matchTyped`. Curly
  apostrophes already count as straight ones. Open: letters that look alike but differ
  (Chișinău with a comma below, as in the data, or a cedilla, as many keyboards type
  it), and a look-alike flag's country (Chad for Romania) in "Name the flag", which the
  server's rule would also need to accept.

## 10. Which countries the games ask about: a setting for the small ones

- **Needed for:** before hosting (the user's wish, 2026-12-09).
- **Today:** the games ask about every country and territory in `countries.json`,
  including microstates and tiny islands that many lists don't count as countries.
- **Wanted:** a round setting, by default the "bigger countries" only, with the player
  able to include all the small states and islands too. Every game, every method.
- **Approach:** pick a metric to split on, using data already in the dataset or added
  by `data/build.ts`: area (`Country.area`), UN membership or independence (`unMember`,
  `independent`), population (not in the data yet),
  or a mix (e.g. independent states above a size, territories never). Check the result
  per region, so no region gets too small (a region needs at least 10 countries for a
  leaderboard). The setting goes in the URL with the others
  (`game/settings.ts`, `game/setup.ts` filters the pool) and on the start screens.
- **Scores:** it is a new board dimension like the answer method (ADR 0022): rounds
  save it, bests and boards split by it, `round/GameModes`-style checks on the server.
  Old rounds were played with everything included, so they keep that setting.

## 11. Medals and other rewards

- **Needed for:** a reward system, planned for later (said in the design stage).
- **Today:** a round ends with its score and time, "New best" and the player's place on
  the leaderboard ([ADR 0018](decisions/0018-design-system-atlas-page.md), results).
- **Approach:** to be designed. Since many players will get 10 of 10, rewards should
  depend on time as well as score (e.g. medals for times per mode and region). Leave
  room for it on the results screen and on My scores. The user also wants My scores to
  become more engaging over time, with progress rewards (e.g. regions and games
  completed). Its contents and game pages ([ADR 0018](decisions/0018-design-system-atlas-page.md), My scores) are where medals
  and progress would show: on a game's line and in its record sheet's cells.

## 12. Page backgrounds: which pages get contour lines, and what else

- **Needed for:** a later design step (the user's wish, 2026-12-09).
- **Today:** every page outside the games has contour paper (ADR 0018); the home page
  also has water ([ADR 0024](decisions/0024-start-screens-and-game-tiles.md)).
- **Wanted:** the user feels the drawn contour lines work on some pages but not on
  others. Look at each page's background again, page by page, with the user.

## 13. Regions: splitting the Americas, and countries in two continents

The Americas are one region of 51 countries, much larger than the others. North and
South America (with Central America and the Caribbean somewhere) as regions of their own
would change the region keys that saved rounds and leaderboards use, so it needs a plan
for old rounds and boards. Countries in two continents stay in one region: Turkey was
moved to Europe (ADR 0024), Russia stays in Europe; a country in two regions would be
asked about in both.
