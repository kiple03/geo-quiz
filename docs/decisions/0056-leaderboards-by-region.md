# 0056. The leaderboards' first page shows one region at a time

- **Status:** Withdrawn 2026-12-23, before it was released: the leaderboards get a new design, and
  there was no use in changing them twice. The code was taken out again, so ADR 0046 holds.
  It had superseded "A first page, `/leaderboard`" and "One request for the page" of
  [ADR 0046](0046-fewer-leaderboards.md), and there that only the player in 1st is shown.
- **Date:** 2026-12-23
- **Pictures:** [docs/previews/leaderboards-by-region/](../previews/leaderboards-by-region/README.md)

## Context

The first page had only the boards of the whole world. Someone who played Europe saw "nobody yet"
on every line, and nothing said that the regions were one click further. Being 1st somewhere was
easy to miss.

## Decision

- **A region is picked on the page**, with the chips of the start screens (`RegionPicker`), and the
  table has a line for every game of that region, in the order of the home page, Fill the map's two
  maps included.
- **Each line has the top three**, with their island, time, and score when it isn't full, and the
  player's own place. The player's name is on ochre, and so is their place when it is 1st. On a
  phone or an upright tablet only the 1st and the player's own place are shown.
- **A flag on a region counts the boards the player is 1st on there**, in the chip's corner on a phone.
- **The whole line opens the board**, which stays as it was. Its way back is "← Europe: all games":
  the same region, with the focus on the line of that board.
- **It opens on the region the player last played**, else the whole world. The server tells it for
  a logged-in player, from their newest saved round or map; a round on several regions is passed
  over. Logged out, it is the region this tab last had (ADR 0052). A picked region is in the URL,
  the whole world as `?region=world`, because no region there means the last one played.
- Tied players share a rank. One whose rank isn't the column's has it before their time.

`GET /api/leaderboards` still answers for the whole page, for one leaderboard token:

```json
{
  "boards": [
    {
      "modeId": "map-click",
      "method": "click",
      "region": "Europe",
      "players": 4,
      "top": [],
      "yourRank": 1
    }
  ],
  "fillBoards": [{ "region": null, "hard": false, "players": 3, "top": [], "yourRank": null }],
  "lastRegion": "Europe"
}
```

`top` has up to three entries like a board's. Only boards somebody is on are sent, all regions at
once, so changing the region asks for nothing.

## Considered

- **All 66 boards in one grid**, the player's best places as hills above it: everything in sight,
  but a wall of mostly empty squares, and only the 1st of each.
- **A list of the boards somebody is on**, the player's first: short, but it hides what is still
  free to take.

## Consequences

- The query reads the rounds of every region, not only the world's. Measured on made-up rounds: 55
  ms with 10,000 saved, 0.5 s with 200,000. If that gets slow, keep the answer for a minute.
- A page opened before the deploy can't read the new answer: it says something went wrong until it
  is loaded again.
- Player pages (#113) can use the same query for one player's best places.
