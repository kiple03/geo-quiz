# Fill the map (ADRs 0044, 0047, 0054)

A game of its own, not a mode: no `RoundView`, no entry in `registry.ts`. Its routes come before the `:modeId`
ones in `app/App.tsx`. Its tile is `fillTile`; code that lists a tile's modes must skip it (`isFillTile`).

- `fillGame.ts` is pure: what typed text means, and the clock, which starts at the first letter.
- A name that begins a longer one not yet found counts after `WAIT_MS` or Enter. A close spelling never counts by
  itself: Enter shows the right one, Tab fills it in (`readClose`). The other typing games stay exact.
- Found places are at least `MIN_GAP_MS` apart: the server checks the same.
- Hard mode must not give anything away: all land is one merged path, and an unfound country has no `data-id`,
  hover or name. The paper map is drawn from the blank land, so no border shows.
- `FillMap` is built from `WorldMap`'s parts on purpose, and stays a component of its own.
- The game is kept in the tab in a slot of its own (`keptGame.ts`), not `pendingRound`.
- There is a leaderboard per region and map, but none for counties and states; link to one with `fillBoardLink`.
- `FillScreen.css` has layouts for phones upright and sideways: check both.
