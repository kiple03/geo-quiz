# Data

`build.ts` generates `frontend/public/data/`. The files, the sources and what to do when the build stops are in
[README.md](README.md). Not part of CI.

- The build stops on anything unclear (a new place, a capital without a position, a name that means two countries).
  Fix the cause in `build.ts`; `ALLOW_NEW_PLACES=1` only when a new place is on purpose.
- Names that count when typed (ADR 0039) are kept by hand in `OTHER_NAMES`, `CAPITAL_NAMES`, `OTHER_CITIES` and
  `CAPITAL_OVERRIDES`. Fields without a value are left out. The first of `capitals` is asked and shown; all count.
- `facts.json` is kept by hand and sorted by id, never in the Daily voyage's order.
- Each shape's `id` is a `Country.id`; a shape without a country is neutral land, never asked about.
- The world is cut at 168.6° W, not 180° (ADR 0043), so longitudes go up to 191.4 and Russia and Fiji are whole.
- `world.topo.json` is the whole map, light; `detail/` is finer, a file per country or piece (ADR 0042). Watch the size
  of the first: every player downloads it.
- `outlines/` (`outlines.ts`, ADR 0076) is not cut from the map: look at every changed shape, as the rules for far parts and
  small islands work on each country differently.
- The code it shares with the frontend is imported from `frontend/src/` with `.ts` extensions, so a change there can
  change the data: build again after one.
