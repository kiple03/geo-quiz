# 0046. Fewer leaderboards: none with territories, and a first page with the world's nine

- **Status:** Accepted. Supersedes the boards with territories of
  [ADR 0027](0027-countries-and-territories.md), and the choice of game on a board and the
  header link to one of [ADR 0014](0014-leaderboards.md).
  Its first page is superseded by [ADR 0056](0056-leaderboards-by-region.md): one region at a time.
- **Date:** 2026-12-20

## Context

There were 108 leaderboards: 9 ways to play, on the world and 5 regions, each with and without
territories. Most were empty, and a high place means little when there are that many (issue #128).

## Decision

### Rounds with territories are on no leaderboard

That leaves 54. Those rounds are still saved and count for the player's own bests and My scores;
nothing is deleted. Like rounds on several regions (ADR 0014), they get no place when saved, a
logged-out player isn't told one, and the results have no "Leaderboard" link.

- **The start screen says so before the round**, only when territories are chosen: "These rounds
  count for your own bests, but are on no leaderboard." The results say it in short.
- **An old link with `?territories=on`** opens the board without: the setting is ignored there.
- **The API has no `territories` for boards any more**, neither asked for nor answered. A page
  opened before the deploy may fail to show a board until it is loaded again.

### A first page, `/leaderboard`

The 9 boards of the whole world as an index, like My scores: grouped and ordered like the games
on the home page (`tileGroups()`, then each mode's answer methods), a line for each with

- the game, and how it is answered under it;
- the player in 1st, with their time, and their score when it isn't full. The player's own name
  has their island, as on a board;
- the player's own place, "4th" of 23, on ochre when it is 1st. Logged out, this column is gone.

A board nobody is on says "nobody yet". The whole line opens its board.

Pictures of the agreed page, drawn with the site's own styles and made-up players: laptop by
[day](../previews/leaderboards/laptop-day.webp) and
[night](../previews/leaderboards/laptop-night.webp),
[logged out](../previews/leaderboards/laptop-logged-out.webp), and a phone by
[day](../previews/leaderboards/phone-day.webp) and
[night](../previews/leaderboards/phone-night.webp). On a phone the dotted leaders go, and a
long name is cut with "…".

The header's "Leaderboard" always opens this page. It used to open the board of the game on
screen; the results' link still does.

### Inside a board

It stays as it is: the top three as hills, then the table with the top 20 and the player's own line.
"Answer by" and "Region" stay too. "Game" goes, as the first page is for that, and "← All
leaderboards" leads back, with the focus on the board the player left.

### One request for the page

`GET /api/leaderboards`, public, with the boards' rate limit:

```json
{
  "boards": [
    {
      "modeId": "map-click",
      "method": "click",
      "players": 23,
      "first": {
        "rank": 1,
        "username": "...",
        "score": 10,
        "total": 10,
        "durationMs": 23400,
        "savedAt": "..."
      },
      "yourRank": 4
    }
  ]
}
```

- Only boards somebody is on; the page knows which exist, and their order.
- `yourRank` is null when logged out or not on the board. Hidden players are left out, and aren't
  told, as on a board.
- The same rules and order as a board, worked out in one query over all of them. Measured on
  made-up rounds: 25 ms with 10,000 saved, 0.4 s with 200,000.

**A board is its mode and method here, with no region or question count.** Fill the map (issue
#127) can add its own entry, made by its own rules, and a tile on the home page gives it its place.

## Considered

- **A hill per board**, the leader on top and a mark on the slope for the player. Tried with an
  island, a flag, a triangle, a contour line and a trail: it was pretty but not a list of players,
  it took more room, and no mark looked right. Hills stay where three players share them, on a
  board.
- **Nine requests, one per board:** nothing new on the server, but a visit would take 9 of the 60
  requests a minute, and load 180 entries to show 9.
- **Keeping the boards with territories out of sight:** they could still be reached by a link, and
  the results would still name a place on a board nobody sees.

## Consequences

- Players who were only on a board with territories are on none now. Every round saved before
  ADR 0027 counts as with territories.
- The query reads all the world's rounds each time. If that gets slow, keep the answer for a
  minute, or add an index for it.
- A new game needs nothing on this page but its tile and its modes.
