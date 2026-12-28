# States and counties (ADR 0069)

Norway's counties and the US states, in two games: find it, and fill the map. A game of its own
(`OwnGame` in `game/games.ts`), in a group that is `apart`: no mountain on the leaderboards.
Settings in the URL: `country=us`, `game=find` (`areaGames.ts`).

- It plays with the countries' own screens (`FillPage`, `RoundScreen`), through adapters: `areaGameData` makes the places
  into `Country`s, `GameData.areas` says it is this game, and `resultsApis.ts` puts its API in place of theirs. So a
  change to those screens must be tried here too.
- `AREA_WORDS` has the words and counts of each country.
- A map's projection is its topology's `plane` (`map/planes.ts`). Only the world `goesRound` and has detail files.
- Alaska and Hawaii are in boxes, laid out by container query (`MapPanels`).
- It counts for no globe. Its results are in tables and boards of their own.
