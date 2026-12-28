# 0074. One list of games

- **Status:** Accepted. Supersedes "Tiles group the modes" in [ADR 0024](0024-start-screens-and-game-tiles.md),
  and "it isn't in `homeTiles`" in [ADR 0069](0069-states-and-counties.md).
- **Date:** 2026-12-28
- **Issue:** #186

## Context

The registry ([ADR 0003](0003-frontend-structure.md)) lists the modes: rounds of questions about countries. Fill
the map, and States and counties, are games of their own, in no list, so every page that shows the games named them
by hand: the routes, the ways back, the home page, My scores, the leaderboards and the statistics. States and
counties changed 64 files that were there before. A game's picture on the leaderboards was looked up by a plain
string, so a forgotten one was empty and nothing failed. The Daily voyage took two questions from every mode, so a
sixth mode would have made its round twelve.

## Decision

- **`game/games.ts` lists every game**, in the home page's order: its id, title, group and tint, and either its
  modes (a game of rounds) or the id of its pages (a game of its own). The pages go through it, and `gameModes` is
  made from it. "Other modes" is a group like the others, but `apart`: under a heading of its own on the
  leaderboards, with no mountain.
- **What a game looks like is not in the list, but beside it, by the game's id:**
  - `screens/leaderboard/scenes/pictures.ts`: every game's picture on the leaderboards;
  - `screens/gameParts.ts`: for a game of its own, its home tile, its line on My scores and its card on the
    leaderboards, with how each loads its best;
  - `app/gameScreens.ts`: for a game of its own, its four screens, from which the routes are made.

  Each is a `Record` over the ids in the list, so the typecheck names what a new game lacks.

- **The Daily voyage names the games it asks about** (`game/voyage/pickRound`). A new game isn't in it until it is
  put there.

Rejected: everything in one entry. The header and the settings read the list, so it would load every game's
screens with any page, and import them in a circle. Loading the parts lazily from the entry would keep it one, but
the home page's tiles would then come in after the page.

## Consequences

- **Positive:** A game of rounds is its folder, an entry and a picture; a game of its own also has two more
  entries, which the typecheck asks for. The tests of the pages follow the list too. No page or address changed.
- **Negative:** The home page's code reaches the parts for My scores and the leaderboards, as they are in one file.
  If the pages are split into files of their own (#188) and that turns out to weigh something, split it by page.
- The backend keeps its own lists (`round/GameModes`, `StatisticsService`), and a player's page still names Fill the
  map, as its places come from an API of their own.
