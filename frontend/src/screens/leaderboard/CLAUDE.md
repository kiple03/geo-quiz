# The leaderboards (ADRs 0014, 0046, 0054, 0063)

`LeaderboardsScreen` at `/leaderboard` is the first page. `LeaderboardScreen`, `FillLeaderboard` and `AreasLeaderboard` are the
games' own, all on `GameBoards`.

- A board is a mode and answer method, on the whole world or one region, of rounds without territories. Rounds
  with several regions or territories are on none: `leaderboardLink` takes undefined for them, and
  `?territories=on` is ignored here. The start screen and the results' note say so.
- A new game gets one leaderboard at most, for its main way to play (ADR 0076): `ranked` on its modes, in step with the
  backend's `GameModes.RANKED`.
- Hidden when the API can't be reached: the header's link and the results' "Leaderboard".
- `BoardPeaks` (the hills) is `aria-hidden`, so names link to players' pages only from `BoardList`. It gets a new `key` per
  board, so that the hills rise again.
- The last board stays, dimmed and `inert`, while another loads (ADR 0040).
- Gold (`ui/Ink`) is only for a 1st place.
- `scenes/` takes its colours, `--tint` and `--rich`, from a parent. Every game's picture is in
  `scenes/pictures.ts`: what there are three of, where they stand and what is around them.
- "← All leaderboards" focuses the card of the game one comes from.
