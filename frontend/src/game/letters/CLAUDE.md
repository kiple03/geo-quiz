# A to Z (ADR 0077)

A collection, a game of its own (`OwnGame` with `collection`): on no leaderboard. `CollectionScreen` is its start page,
`LetterScreen` → `LetterPlay` plays one letter.

- Nothing may tell which countries a letter has before it is played: not the small globes, the places or a collected
  letter. A country is under the first letter of the name the game shows (`letterOf`; the server's is `LetterData`).
- The start page has the other start pages' frame (`StartScreen.css`). The book in it (`LetterBook`) is A to Z's own; the home page's (`RegionBook`) stays as it is. The curve of its pages is only
  in `bookPage.ts`: their edges and the letters' shift and slant both come from it. A letter's box isn't square, so its
  print stretches and goes half a pixel under the border, or paper shows between them.
- Typing is `fill/fillGame.ts` with the letter as the area; only the "whole name at once" rule is its own.
- `keptLetters.ts` notes every country found at once, by player, until the server has it (`useLetterResults`). The game in
  `sessionStorage` is only for a reload: a letter that was left never goes on.
- `useLeaveGuard` keeps a copy of the history entry while a letter is guarded, out of the router's sight. Navigate only
  after it is gone (`dropGuard`).
- `LetterPlay` stays mounted from letter to letter, so the globe does too: a new letter resets its state.
- The screens and `globe/` are a file of their own that the home page doesn't download (`loadLetterScreens`). Import from
  them only there; what the tile, My scores or `games.ts` need stays small and outside.
- `globe/` prints in a worker. Its sizes are for a map 4096 px wide; phones get 2048. It doesn't turn by itself
  (Marius's choice) and is drawn only when something changes: ask for a drawing with `redraw`.
- Two layouts, at 56rem: the globe beside the field, or above it. Check S (26) and O (1) at 375×640 and 1280×650.
