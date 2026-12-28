# Find the city (ADR 0078)

A game of its own, `unranked`. `CityStartScreen`, then `CityScreen` → `CityPlay`: `CityQuestion` for each city, `CityResults`.

- `loadCityScreens` puts the screens in a file that the home page doesn't download. The tile, the strip and `games.ts`
  may import `cityGames`, `cityRound`, `keptCities` and the `use…` hooks, never a screen, `cityRules` or `CityMap`.
- `cityRound.ts` is pure and is what is kept in the tab. A round holds its rules: read them from it, not from the settings.
- The server scores the guesses again: keep `cityRules` and its `CityLevel` in step. Guesses are rounded to 3 decimals,
  so both see the same.
- A distance is to the city's edge (`City.radius`), 0 inside it, for the level's km too. Only a city's last guess gives km;
  the tries count before them, or missing on purpose for the clue would pay. Never show a ring of the distance.
- `CityMap` stays mounted for the round; a new `question` zooms out. Marks are in screen px and placed by `update`,
  outside React; areas are in map units, drawn on every copy of the map. A new marker must not draw the countries again
  (`Countries` is memoized).
- The main button is one throughout, `aria-disabled` rather than `disabled`, so it keeps the focus.
- jsdom has no screen matrix, so tests place the marker with the arrow keys.
- Laid out by `modes/map-click/MapClickPlay.css` and `results/results.css`: a change there shows here too.
