# 0063. Leaderboards like pages of an old atlas

- **Status:** Accepted. Supersedes the first page of [ADR 0046](0046-fewer-leaderboards.md), the
  leaderboards' slip and rules of [ADR 0040](0040-page-polish.md), the table and highlighter of
  [ADR 0018](0018-design-system-atlas-page.md), and "(you)" shown on your own row in
  [ADR 0055](0055-islands-on-leaderboards.md).
- **Date:** 2026-12-24
- **Issue:** #165
- **Pictures:** [docs/previews/leaderboard-redesign/](../previews/leaderboard-redesign/README.md)

## Context

The first page was a list of eleven boards that didn't say it was only the whole world, so games
played on a region looked unplayed. The other regions and ways to answer were hidden behind choices,
and being 1st looked like any other row. A page for one region at a time (ADR 0056) was tried and
withdrawn.

## Decision

### The first page: the whole world, a card per game

- **A landscape with a mountain per game,** in the colours of the home page's tiles, with who is
  1st on each summit. Nothing else is told there.
- **A card per game** in the look of its home tile: the top three beside the game's own things
  (globes, balloons, monuments, ships), then the player's own place when it is further down. The board
  is the game's first question and answer method; Fill the map's is the normal map.
- **A player who isn't on it yet** has a dashed row with their name and "Play".
- **The whole card opens the game's boards,** where the regions are ("All regions"). So names on
  the cards are no links.

### Inside a game: all its boards on one page

- **The regions are along a scale bar,** with the player's place under each. Those places are
  new: two endpoints, `GET /api/leaderboards/{modeId}/mine?method=` and
  `/fill-the-map/mine?hard=`, for logged-in players. Without them the page works as before.
- **The question and the answer method are drawn buttons** on the sheet, always visible, on a phone
  too. The URL is still one board's, so old links work. A game with one method has no such buttons.
- **The hills stay,** now with the game's things as scenery at the sides, which come in once and
  stay while the player looks at other boards of the game. Below 62rem there is no room: the picture is
  beside the title.
- **A quiet Play button** leads to the start screen with the same settings. The red one is kept
  for starting a round.
- **No dates and no rules.** The score is shown only when it isn't full.

### Gold means 1st

Your own row is marked in the game's darker shade, and your place is plain text. Only a 1st place is
on gold, drawn by hand (`ui/Ink`). On the Flags sheet, itself nearly gold, it is a brighter yellow.

### After a round

The results tell the place on the board only when that round got it. "Your best puts you 1st", said
after a slower round (ADR 0022), is gone: the leaderboards show it.

### A sea chart behind both pages

Compass roses and their lines (`ui/SeaChart`) in place of the contour lines.

## Consequences

- **Positive:** The way to every board is on the page of its game, and the player sees at a glance
  where they stand in each region.
- **Negative:** The first page shows 4 of the 11 world boards. The others are one press further.
- `GET /api/leaderboards` now answers `top` and `you` instead of `first` and `yourRank`. A page
  opened before the deploy can't show the boards until it is loaded again.
- The drawings are code, no pictures to download. Rough.js was already used by the home page.
