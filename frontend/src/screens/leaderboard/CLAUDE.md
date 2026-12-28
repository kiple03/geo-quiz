# The leaderboards (ADRs 0014, 0046, 0054, 0063)

`LeaderboardsScreen` at `/leaderboard` is the first page. `LeaderboardScreen`, `FillLeaderboard` and `AreasLeaderboard` are the
games' own, all on `GameBoards`.

- A board is a mode and answer method, on the whole world or one region, of rounds without territories. Rounds
  with several regions or territories are on none: `leaderboardLink` takes undefined for them, and
  `?territories=on` is ignored here. The start screen and the results' note say so.
- Hidden when the API can't be reached: the header's link and the results' "Leaderboard".
- `BoardPeaks` (the hills) is `aria-hidden`, so names link to players' pages only from `BoardList`. It gets a new `key` per
  board, so that the hills rise again.
- The last board stays, dimmed and `inert`, while another loads (ADR 0040).
- Gold (`ui/Ink`) is only for a 1st place.
- `scenes/` takes its colours, `--tint` and `--rich`, from a parent. A game's picture is looked up by a plain string
  (`scenes/SceneThing.tsx`, `HillScene.tsx`): a game missing there gets an empty picture, and nothing fails.
- "← All leaderboards" focuses the card of the game one comes from.
