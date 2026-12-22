# 0047. Fill the map: how it is built, saved and ranked

- **Status:** Accepted. Decides what [ADR 0044](0044-fill-the-map.md) left to the build.
- **Date:** 2026-12-21
- **Issue:** #127

## Context

ADR 0044 decided the game and its screens, and left five questions to the build: a game mode or
a screen of its own, how a result is saved and ranked, what happens to another unfinished round,
how hard mode draws one land without seams, and what screen readers are told. The answers below
were agreed with the issue before the build.

## Decision

### A game of its own, not a game mode

The round engine (`game/engine/`) asks one question at a time, and the screens around it
(`RoundView`, `ResultsView`, saved rounds, boards of 10) are built on that. A game of 197 answers
in any order would bend all of it. Fill the map is a game of its own in `game/fill/`:

- **Its id is `fill-the-map`**, in the same URLs as the other games: the start screen at
  `/games/fill-the-map`, the game at `/play/fill-the-map`, its board at
  `/leaderboard/fill-the-map`, its scores at `/scores/fill-the-map`. They are routes of their own,
  before the `:modeId` ones. Settings in the URL: `region` as in every game (one region or none),
  and `map=hard` only when hard.
- **A pure engine** (`game/fill/fillGame.ts`, no React): the region and hard setting, the
  countries found with when each was found (ms of playing time), the clock's state (not started,
  running since, or stopped with the time so far), given up or full. It answers a typed text
  (found, already found, territory, in another region, waits, nothing) and makes the result.
  In a region game, a country of another region says so ("Japan isn’t in Europe"), like a
  territory, and the field is emptied.
- **Its own map** (`game/fill/FillMap.tsx`), built from `WorldMap`'s parts (`useMapZoom`,
  `useMapDetail`, `map/cull.ts`, `map/wrap.ts`, `ZoomButtons`, the two copies of ADR 0043) but
  not `WorldMap` itself: nothing is clicked to answer, there are no dots (ADR 0044) and no
  keyboard cursor. `WorldMap` and the map game don't change.
  A country found out of view is brought in with `useMapZoom`'s `nudge` (the least move at the
  same zoom). The phone layout is by width (`max-width: 760px`), not orientation: the keyboard
  shrinks the screen's height.
- **Shared:** `countryNames()` and `typedKey()` (ADR 0023, 0039), `DegreeFrame`, `ScaleBar`, the
  start screen's frame and globe, the tiles, page titles, My scores and the leaderboard pages.
- **The tiles** (`game/modes/tiles.ts`) take a tile with a game instead of modes: `GameTile` gets
  `game: 'fill-the-map'` beside `modes`, and code that lists a tile's modes skips it. The tile is
  second in "Map modes", lilac, with the picture `{ kind: 'fill' }`.

### Saving a result

**One table, `fill_results` (V11)**, a row per finished game of a logged-in player:

| Column                      | What                                                           |
| --------------------------- | -------------------------------------------------------------- |
| `id`                        | identity                                                       |
| `user_id`                   | `REFERENCES users ON DELETE CASCADE`                           |
| `client_result_id`          | uuid made by the browser; unique per user, so a retry finds it |
| `region`                    | a region, or null for the whole world                          |
| `hard`                      | boolean                                                        |
| `found`, `total`            | how many were found, and how many countries the area has       |
| `duration_ms`               | the playing time (the clock, time away left out)               |
| `started_at`, `finished_at` | the browser's clock, as in rounds                              |
| `saved_at`                  | `now()`                                                        |
| `found_ids`                 | `text[]`, the countries found in the order found (for #107)    |

The migration only adds a table, so the release before it keeps working (ADR 0033).

**`POST /api/fill-results`** sends `{ id, region, hard, startedAt, finishedAt, durationMs, found:
[{ id, atMs }] }`, at most 197 entries (about 4 KB). `atMs` is when each was found, in playing
time. The server checks, and answers 400 with `errors` otherwise:

- every id is a country (`isCountry`, not a territory), in the region, and none comes twice;
- `total` is worked out by the server from the region, never sent;
- the `atMs` go up, at least 250 ms apart (a name can't be typed faster), and the last is no
  later than `durationMs`;
- `durationMs` is no longer than `finishedAt - startedAt`, and times are in order.

Only the ids are stored, not their times. The answer is `{ result, place }` like a round's
(`place` only for the whole world, normal mode). It uses the saving-rounds bucket (by username).

**`GET /api/fill-results/mine/bests`**: one best per region and hard setting, with `played` and
`full` (games with the whole map). **`GET /api/fill-results/mine`** pages the player's games like
rounds (20 a page, `?before=`, ordered by `(saved_at, id)`).

**Ranking**, for bests and the board: most found, then time in tenths of a second (as shown;
ties share a rank), then first saved. A full map isn't needed.

**The board:** the whole world, normal mode only. `GET /api/leaderboards/fill-the-map`
(public, the boards' rate limit, in `SecurityConfig`'s public list) with the top 20 and the
player's own entry, hidden players left out, each player's best. `GET
/api/leaderboards/fill-the-map/place?found=&durationMs=` gives the rank a game would have (ADR
0040), for a logged-out player. A game is ranked only if it took at least 250 ms per country
found. Worked out when read, not stored, like the other boards. Until `/leaderboard`'s list of
boards (ADR 0046) is built, the board is reached from the end and from the leaderboard page's
"Game" chips, where Fill the map is second, as on the home page; the list gets a line for it in
the "Map modes" group. The page (`screens/leaderboard/FillLeaderboard`) shares the other boards'
table and hills (`BoardTable`, `BoardPeaks`), with the countries found as the score.

**My scores:** a line in "Map modes" with the best over every setting (the largest share of
its map, then the fastest), and `/scores/fill-the-map` (`screens/scores/FillScoresScreen`): a
record sheet of regions by normal and hard, then the maps played, 20 at a time.

**The end** (`game/fill/FillSaveNote`) saves a logged-in player's game by itself when at least one
country was found, with "12th on the world leaderboard." or "Saved to your scores."; above it
"New best" once a better game is saved, a full map as a green "Map complete" stamp (`.stamp-note`:
"The whole map: all 14 countries of Oceania. 21 more than your best before."), or
"Your best: 176 in 16:20", measured against the best read when the game started. A logged-out
player is told the place it would have, and the game is kept (`finished`) to be saved after
logging in, as in ADR 0012.

**Account deletion:** the rows cascade with the account. `AccountService.delete` needs nothing
more.

**Privacy page:** a new line for the countries found in each saved game, and a new date.

### Its own slot in the tab

The game is kept in `sessionStorage` under its own key, `geo-quiz.fillGame`
(`game/fill/keptGame.ts`), not in the rounds' slot (ADR 0029). A map waiting and a round of 10
waiting don't push each other out: each is pinned to its own tile. Starting a new map drops only
the old map. The slot holds either the game being played (`playing`, written after each country
and when leaving) or a finished game a logged-out player may still save after logging in
(`finished`), with its owner as in `pendingRound.ts`. Going on works as in ADR 0029: a new
client id each time it is taken up, the same countries and time. The clock runs again as soon as
the game is on screen.

### Hard mode: one merged land

Hard mode draws all land as **one path**: `merge()` from topojson-client over every geometry of
`world.topo.json`, worked out once and cached, with its outline as the coast. Unfound land has no
paths of its own, so it has no `data-id`, no hover, no click and no name to give a border away.
The finer detail (ADR 0042) is used **only for found countries** in hard mode; the blank land
stays the light world shape at every zoom, so its coast is coarser when zoomed far in, but there
is never a seam between detail files.

### What screen readers are told

- **The message line is the one polite live region**: "✓ Norway. 90 of 197.", "You already
  have Norway.", "Greenland is a territory.". The count beside the field isn't live, so nothing
  is read twice.
- **The clock is hidden** from screen readers while it ticks; the time is in the end's heading.
- **The map is one image** for screen readers in both modes, labelled "Your map: 89 of 197
  countries", with no names of countries: names would be hints. Its zoom buttons stay.
- **At the end**, the list of missed countries is the way in: picking one names it on the map.

## Consequences

- A second kind of game next to rounds of 10, with its own engine, table, endpoints and slot.
  Shared parts (typing, map parts, start screen frame, tiles) stay shared.
- `WorldMap` doesn't change; `FillMap` repeats some of its wiring.
- Hard mode's coast is the light map's when zoomed far in.
- #107 can count the countries a player has found from `found_ids`.
