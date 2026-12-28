# Data

Generates the country dataset used by the game. The output is static data committed to
`frontend/public/data/` and loaded by the frontend with `fetch` — see
[ADR 0001](../docs/decisions/0001-static-data-first.md) and
[ADR 0002](../docs/decisions/0002-map-click-core-mode.md).

## Running

Requires Node.js 24 (it runs `build.ts` directly, without a compile step).

```sh
cd data
npm install
npm run build       # writes frontend/public/data/, prints output sizes
npm run typecheck   # tsc --noEmit
```

Sources are downloaded once into `data/.cache/` (git-ignored). Delete that folder to
download them again. Commit the regenerated files in `frontend/public/data/`.

## Output

| File              | Contents                                                                     |
| ----------------- | ---------------------------------------------------------------------------- |
| `countries.json`  | One entry per country on the map: id, names, capitals, land borders, …       |
| `world.topo.json` | TopoJSON, object `world`. Each geometry's `id` matches a `countries.json` id |
| `detail/`         | Finer shapes, loaded when the map is zoomed in (ADR 0042); see below         |
| `flags/<id>.svg`  | One 4:3 flag per country id (not Antarctica), plus `LICENSE.txt` (ADR 0008)  |
| `areas/`          | Counties and states with their maps, and small sketches (ADR 0069)           |
| `outlines/`       | Each country's shape for the Outlines game, as ready SVG paths (ADR 0076)    |
| `a-to-z/`         | The land on the letters' small globes (ADR 0077)                             |
| `cities.json`     | The cities of Find the city, picked by hand in `cities.ts` (ADR 0078)        |
| `facts/<id>.json` | What a country's "About" page tells, from the hand-kept `facts.json`         |

Shapes whose `id` is not in `countries.json` are neutral land (e.g. Somaliland): drawn,
but never asked about. Territories without a Natural Earth shape (e.g. Réunion) are not in
the dataset; Gibraltar is a shape, kept as neutral land so the places stay as they were
with 1:50m (ADR 0042).

`detail/` has one TopoJSON file per shape id, with object `land`, simplified much less than
`world.topo.json` (`DETAIL_TOLERANCE_M`). A large country is cut into pieces of at most
40 KB gzipped: such a piece also has `coast`, the lines of its coast and borders inside its
cell, as the piece's fill reaches a little past it and is drawn without an outline.
`detail/index.json` lists every file with its id, the box (or two, either side of 180°) of
its land, and for a piece its `cell`, all in degrees.

The world is cut at 168.6° W, in the Bering Strait (ADR 0043), so longitudes of shapes and
cells go from -168.6 to 191.4: Russia and Fiji are in one piece, and only Antarctica is cut.
The build fails if another shape reaches over the cut. The boxes in `index.json` are in
ordinary degrees, -180 to 180.

`areas/<country>.json` (`areas.ts`) has a country's `places` (ids are ISO 3166-2, `NO-46`), and its `maps`:
TopoJSON like `world.topo.json`, each with the `plane` it is drawn on (`frontend/src/map/planes.ts`).
`areas/sketches.json` has the small drawings on the home and start pages as ready SVG paths. The build stops
if a country hasn't as many places as it should, or if a name means two of them.

## Sources and licenses

| Source                                                                                                                                      | Used for                     | License                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | --------------------------------------------------------- |
| [Natural Earth](https://www.naturalearthdata.com/) 1:10m admin-0, `v5.1.2`                                                                  | Country shapes               | Public domain                                             |
| Natural Earth 1:10m populated places, `v5.1.2`                                                                                              | Capital places               | Public domain                                             |
| Natural Earth 1:10m admin-1 and lakes, `v5.1.2`                                                                                             | US states                    | Public domain                                             |
| [Kartverket](https://www.kartverket.no/), through [fylker-og-kommuner](https://github.com/robhop/fylker-og-kommuner), pinned commit         | Norway's counties since 2024 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [OpenStreetMap](https://www.openstreetmap.org/copyright), through `@geo-maps/countries-land-10m` 0.6.0 (npm) and, for Monaco, `monaco.json` | Outlines of small countries  | [ODbL](https://opendatacommons.org/licenses/odbl/1-0/)    |
| [mledoze/countries](https://github.com/mledoze/countries), pinned commit                                                                    | Country metadata             | [ODbL](https://opendatacommons.org/licenses/odbl/1-0/)    |
| [flag-icons](https://github.com/lipis/flag-icons), exact npm version                                                                        | Flag SVGs                    | MIT                                                       |

Versions are pinned at the top of `build.ts` and `areas.ts`, and flag-icons and the OpenStreetMap
shapes in `package.json`. `monaco.json` is a copy of
[Data:Monaco/Monaco.map](https://commons.wikimedia.org/wiki/Data:Monaco/Monaco.map), as the package's Monaco is broken.

## When the build fails

The script stops if a shape can't be matched to metadata, or a UN member has no shape.
Fix it in `build.ts` by adding the code to `NE_TO_CCA3` (the two sources use different
codes for the same country), to `NEUTRAL_LAND` (a shape that should not be asked about) or
to `MERGED_INTO` (a shape that is part of a country). It also stops if the places on the
map change (a new or lost id, a changed region or `isCountry`) compared with the committed
`countries.json`; run it with `ALLOW_NEW_PLACES=1` when that is on purpose.

Other names for typed answers ([ADR 0039](../docs/decisions/0039-names-that-count-and-nearby-options.md))
are kept by hand in `build.ts`: `OTHER_NAMES`, `CAPITAL_NAMES`, `OTHER_CITIES`, and
`CAPITAL_OVERRIDES` for countries with several capitals. The build stops if a country's name
would mean two countries, or if a listed name counts already by the spelling rule
(`frontend/src/game/typing/typedKey.ts`): remove it then.

The flag step stops if a country has no flag in flag-icons, or if two flags are identical.
Fix it in `frontend/src/data/flags.ts`: `NO_FLAG` for a country without a flag,
`SHARED_FLAGS` for one that flies another country's flag.

The outlines stop if a place has no shape: give it a source in `outlines.ts`, or leave it out of the game with
`NO_OUTLINE` in `frontend/src/data/outlines.ts`.

Every capital gets a `[longitude, latitude]` in `capitalPositions`: Natural Earth's
populated place of that name in that country. The capital step stops if a capital has no
place, or its place lies off the country's shape. Fix it in `build.ts`:
`CAPITAL_NAMES_IN_NE` when Natural Earth has it under another name (Ulaanbaatar),
`CAPITAL_POSITIONS` for a capital it doesn't have (small territories, with the position
by hand).

Only byte-identical flags are caught. After bumping flag-icons, look over the flags of
new or changed territories: one drawn differently but looking the same as another
country's (like France and its territories) must be added to `SHARED_FLAGS` by hand.
