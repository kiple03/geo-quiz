# 0014. Leaderboards: a board per mode and region, client scores accepted with checks

- **Status:** Accepted. A board is also keyed by the answer method (`?method=`,
  [ADR 0022](0022-answer-methods.md)). Boards rank by how long a round's questions were
  asked, not by `finishedAt - startedAt` ([ADR 0026](0026-settings-page-and-answering-time.md)).
  `/leaderboard` is a first page with the world's boards, and the game is chosen there
  ([ADR 0046](0046-fewer-leaderboards.md)).
- **Date:** 2026-12-03

## Context

Players can save rounds ([ADR 0012](0012-saved-rounds.md)) and see their own best round per
mode ([ADR 0013](0013-paged-rounds-and-bests.md)). Leaderboards compare players, so they need
their own rules: which rounds are comparable, how they rank, and how far to trust them.

What shapes the choices:

- **Every round has 10 questions** (`DEFAULT_QUESTION_COUNT`; there is no setting for it yet).
  Every region the menu offers has at least 24 countries, so every honest round has
  `total = 10`.
- **A round can cover any set of the 5 regions**: 32 choices per mode. A perfect round on
  Oceania is not comparable with one on the whole world.
- **The client can't be trusted** (ADR 0012), and the answers are in the public static data
  ([ADR 0001](0001-static-data-first.md)). A script can play a perfect round in a second
  whatever the server does: server-issued questions would make the game depend on the server
  and still not stop it.
- **Usernames are public** ([ADR 0011](0011-accounts-and-authentication.md)); nothing else
  about a player is.
- **Few players.** This is a personal project; the boards should be useful with a handful of
  players and stay cheap with many.

## Decision

### A board per mode and region

A board is a mode with either the whole world or one region: 5 modes × 6 = 30 boards.
Rounds with several regions are still saved and shown on "My scores", but are on no board.
A region needs at least 10 countries for a board: Antarctic (4 entries, not offered in the
menu) has none.

### Which rounds count

A saved round is on its mode's board for its region when:

- it has exactly 10 questions (`total = 10`, a backend constant kept in step with
  `DEFAULT_QUESTION_COUNT`);
- it has no region (the world) or exactly one;
- it took at least 0.5 seconds per question (`finished_at - started_at >= 5 s`);
- its player is not hidden from leaderboards (below).

This is worked out when a board is read, not stored, so rounds saved before this ADR count
too, and the rules can change without a migration.

### Ranking

Each player appears once per board, with their best round on it:

1. the highest score (every round has the same total);
2. then the shortest time (`finished_at - started_at`, client clock: the time "My scores"
   shows), in tenths of a second, as the board shows it;
3. then the first saved (`saved_at`, server clock), so a tie keeps the round that reached it
   first.

The time includes the pause after each answer: 1 second after a right one (or less if the
player presses "Next"), and as long as the player looks at the map after a wrong one. Every
player gets the same pauses. With them a perfect round takes over 10 seconds; a player who
presses "Next" at once each time can go faster, but not below the floor (next section).

Players with the same score and the same time in tenths of a second share a rank
(`1, 2, 2, 4`). A finer time would give different ranks to times that look the same, and a
client clock is not precise to the millisecond anyway.
Unlike ADR 0013, time decides more than ties here: with 10 questions many players will reach
10/10.

All time only. A view over a window (e.g. this month) can be added later; it would filter on
`saved_at`, the server's clock (ADR 0012).

### How far client scores are trusted

The server still scores every round itself (ADR 0012), so the score can't be edited. What it
can't check is whether the client asked the questions it claims, or how long the round took.
We accept that, and limit the damage:

- **A time floor.** Rounds faster than 0.5 s per question are not ranked (they are still
  saved). It stops the simplest cheat, editing the times in the request, without affecting
  real play.
- **Hiding a player.** `users.hidden_from_leaderboards` (default false) takes a player off
  every board. It covers cheaters and unsuitable usernames. It is set by hand in SQL; an
  admin screen can come later. A hidden player is not told; their own rounds are unchanged.

Server-issued rounds, or a server-measured time, would not stop a script with the public data
and would tie playing to the server, so we don't build them.

### What is public

A board entry shows the rank, the username, the score and total, the time, and the date it
was saved. Not the answers, the client's timestamps, or anything else about the player.
Boards are public: no login is needed to read them.

### API

`GET /api/leaderboards/{modeId}?region=<Country.region>` (public; no `region` for the whole
world):

```json
{
  "modeId": "map-click",
  "region": "Europe",
  "entries": [
    {
      "rank": 1,
      "username": "...",
      "score": 10,
      "total": 10,
      "durationMs": 23415,
      "savedAt": "..."
    }
  ],
  "you": null
}
```

- `entries`: the top 20, best first. The server fixes the size; there is no paging.
- `you`: the logged-in player's own entry when they are on the board but not in the top 20;
  else `null` (also when logged out). The frontend highlights the player's row when they are
  in the top 20.
- 400 with `errors.modeId` or `errors.region` for an unknown mode, or a region without a
  board.
- Listed as public in `security/SecurityConfig` (GET only).

Migration V4 adds the `users` column and an index on `rounds (mode_id, regions)` for reading
a board.

### UI

- **`/leaderboard/:modeId`**, with the region in the URL as on `/play`
  (`?region=europe`, parsed by `game/settings.ts`; one region at most), so a board can be
  linked. Pickers for the mode and the region; the table shows rank, player, score, time and
  date, with the player's own row marked, and their `you` entry under the table.
- **A "Leaderboard" link in the header** for everyone, hidden when the API can't be reached
  (like the account links).
- **The results screen links to that round's board** when the round could be on one (world or
  one region).
- A screen explains which rounds count.

## Consequences

- **Positive:** Comparable boards, readable without an account, with no change to saving or
  to anonymous play. Existing rounds count at once. The rules live in one query and can
  change without a migration.
- **Negative:** A modified client or a script can still reach the top of a board, as long as
  it isn't implausibly fast; the defense is hiding the player by hand. Rounds with several
  regions are never ranked. The backend gets another constant to keep in step with the
  frontend (the 10 questions). Timed ranking uses the client clock.
- **Follow-up:**
  - A time window (this month) for boards that fill up at 10/10.
  - An admin screen for hiding players, if hand-written SQL becomes a chore.
  - If question count becomes a setting, it becomes part of a board's key.
  - Rate limiting (next on the roadmap) also covers the public board endpoint.
