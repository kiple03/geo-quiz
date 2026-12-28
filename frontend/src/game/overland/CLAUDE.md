# Overland (ADR 0080)

A game of its own, `unranked`. `OverlandStartScreen`, then `OverlandScreen` → `OverlandPlay`: `OverlandRound`, then
`OverlandResults`.

- `loadOverlandScreens` puts the screens in a file that the home page doesn't download. The tile, the strip and `games.ts`
  may import `overlandGames`, `keptJourney` and the `use…` hooks, never a screen, `routes` or `OverlandMap`.
- How many countries a perfect route has (`Journey.perfect`) or how many are left must not show while playing, nor anything that tells it.
- `routes.ts` is pure. The server makes the journey again: keep `bordersOf` and `BETWEEN` in step with its `Borders` and
  `JourneyLength`.
- The results' sentence is one; what cost each other country is marked in the list, so nothing is left unexplained.
- `Named.shown` costs one more: count with `countOf`, never `named.length`.
- A route is perfect only if every country named is on a perfect one; one of those named too early is fine.
- `OverlandMap`: the names, dots and pins are in screen px and placed by `placeNames` on every frame, outside React. A border
  that is only at a far part of a country gets a point in `BY_WAY_OF`, or its line crosses a third country.
- On an upright phone the field is under the map, right above the keyboard, whether it is open or not.
- Laid out by `fill/FillScreen.css` and `results/results.css`: a change there shows here too.
- Tests use the real countries (`countries.json?raw`), as the fixture's have no borders.
