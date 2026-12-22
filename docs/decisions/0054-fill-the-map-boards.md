# 0054. Fill the map has a leaderboard for every region, normal and hard

- **Status:** Accepted. Supersedes "The board" of [ADR 0047](0047-fill-the-map-build.md), and "One
  leaderboard" and "Regions and hard mode" of [ADR 0044](0044-fill-the-map.md).
- **Date:** 2026-12-22
- **Issue:** #152
- **Pictures:** [docs/previews/fill-leaderboards/](../previews/fill-leaderboards/README.md)

## Context

Fill the map had one board: the whole world on the normal map. A player who filled Europe, or the
hard map, only saw their own best, and looked for a board that wasn't there.

## Decision

- **12 boards:** the whole world and each of the 5 regions, on the normal and the hard map. The
  order stays: most countries, then tenths of a second, then first saved.
- **Only maps of the region's size today are ranked** (`total` equals what the region has now:
  Europe 46, Asia 48). Turkey moved (ADR 0050), and 47 of 47 can't be compared with 46 of 46. Older
  maps stay in the player's own scores and bests. They are left out before each player's best is
  picked, so an old map never hides a newer one. If a region changes size again, its boards start
  over.
- **On the board:** "Map" (Normal, Hard) and "Region" as chips, folded into the slip on a phone, as
  on the other boards (ADR 0040), in the URL as on the start screen (`?region=europe&map=hard`).
- **The first page** (ADR 0046) has two lines for the game, "normal map" and "hard map", each the
  whole world's board.
- **The end of every map** tells its place ("3rd on the hard Europe leaderboard."), also the one it
  would have to a logged-out player, and links to that board.
- **The API:** `GET /api/leaderboards/fill-the-map` and its `/place` take `region` and `hard`.
  Without them they mean the whole world, normal, so a page opened before the deploy keeps working.
  The first page asks for its two boards separately; if one fails, only its line says so.
- **Long results aren't cut on phones:** this game's score and time columns are wider, for
  "197 / 197" and "1:02:14.3", and a result on the first page may take two lines.

## Consequences

- **Positive:** Maps saved before this are ranked from the first day. No migration: the index of V11
  is on region and hard already.
- **Negative:** Some of the 12 boards will stay nearly empty while there are few players.
