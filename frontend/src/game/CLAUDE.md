# Rounds of questions

`engine/` is the round itself (pure, no React), `modes/` the games, `GameScreen` → `RoundView` →
`ResultsView` the screens. Fill the map (`fill/`), States and counties (`areas/`), A to Z (`letters/`), Find the city (`cities/`), Overland (`overland/`) and the Daily voyage
(`voyage/`, guide in `screens/voyage/`) are games of their own.

## Modes and settings

- `games.ts` lists every game (ADR 0074), and the shared pages read it: never name a game in one of them.
- A game of rounds is a mode's folder in `modes/`, an entry in `games.ts` (reverse pairs share one, neighbours differ
  in tint) and a picture in `screens/leaderboard/scenes/pictures.ts`. The backend's part is in the root guide.
- A game of its own (`OwnGame`) has instead its parts in `screens/gameParts.ts` and its screens in `app/gameScreens.ts`.
  The typecheck fails while one is missing. An `unranked` game (ADRs 0077, 0078, 0080) has no leaderboard and no scores page. Don't import a screen or a part into `games.ts`: the header and every page
  load it, and `settings.ts` needs it, so it would be an import cycle too.
- A filter for every mode goes in `setup.ts`, not in a mode.
- Settings are in the URL (`settings.ts`), and written only when they aren't the default: `?region=`,
  `?answer=type` (the first of a mode's `answerMethods` is the default), `?territories=on`. The speedrun setting isn't.
- Each answer method, and rounds with territories, have their own bests (ADRs 0022, 0027). Rounds with
  territories or several regions are on no leaderboard (ADR 0046).
- Each country has one region, the source's: Turkey is in Asia, Russia in Europe (ADR 0050).
- Outlines (`outline/`, ADR 0076): nothing may tell how large the country is (no scale, no map before the results); a wrong
  answer's shape beside the asked one is as large as it (ADR 0081). Places
  without a good shape are in `NO_OUTLINE` (`data/outlines.ts`).
- A mode lists the datasets it needs besides the countries in `GameMode.datasets`. `world` is loaded for every
  round; if only that fails, the round goes on without its maps.
- Multiple choice (`choice/`): wrong options are drawn from nearby, never two with the same label, and no
  territories unless the round has them (ADR 0039).

## A mode's `Play`

- It must never add global listeners or take focus: `Specimen` shows it `inert` on the start screen.
- It must show its feedback from its props alone, as it may mount mid-answer (ADR 0029).
- It marks its main answer input with `data-autofocus`; `RoundView` moves the focus there (ADR 0005).
- Its root has the class `round-question`. The inset map (`GameMode.inset`) is drawn by `RoundView`, outside `Play`.

## Answering

- Every answer waits for Next, unless the speedrun setting moves on after a right one.
- A round's time is `RoundResult.durationMs`, the sum of `answeredAt - askedAt` (ADR 0026). Never use
  `finishedAt - startedAt`.
- Typing (ADRs 0022, 0039): only the letters count (`typing/typedKey.ts`), with no help with misspellings;
  the names that count are in `typing/names.ts`. Both are shared with `data/build.ts`. `AnswerRecord.answer` is '' when
  the text named no country.
- While asking, the inset globe must look the same whatever the answer is. A picture's label line is always
  there (a no-break space while asking).

## Leaving and saving

- The round being played is kept in the tab after every change (`pendingRound.ts`, ADR 0029; one slot, shared with
  a finished round that waits for a login). Going on with it gives it a new round id, so a duplicated tab never
  saves under the same one.
- Leaving while a question is asked stops its clock; hiding the tab isn't leaving.
- `GameScreen` waits for the session (5 s at most) before a round with a known player goes on. One whose save
  got a 401 is kept for that player only.
- Log out hides what the tab keeps of a player until they log in again; a login that ended by itself doesn't (ADR
  0079). A game that keeps something in the tab asks `ownedBy`, takes its owner from `useOwner`, and leaves for its start
  page when `useOwnerLeft`.
- What the games of their own share: `keptSlot` (what is kept in the tab), `OwnSaveNote`, `useOwnBests` and `useRoundOwner`.
- A save may answer after the next round began: drop or replace only what is kept under its own id.
- `RoundView` makes the round id once, with `randomUuid()` (which works on plain HTTP too), so a retry or StrictMode
  never saves twice. Finished results show again on Back and reload, never saved twice (`shownResults.ts`).
- The save waits for the bests read when the round started, or "New best" would compare with itself.
- `RoundSaveNote` is `aria-live`, not `role="status"`, which the modes use, and never takes the focus from "Play
  again".

## Layout

- On a phone (up to 560 px wide) a map round is the map, with the question and the answer on cards over it and no site
  header (ADR 0087, `MapClickPlay.css`; Find the city and the voyage's map questions too). Go by width, never
  `orientation`: an open keyboard may leave the page wider than high. What is left above it: `useTypingRoom`.
- A round fits on one screen (ADR 0036): the map has the `1fr` row, everything else has reserved heights, so nothing
  moves while answering. Check a change at 375×640 and 1280×650 (a phone's and a laptop's screen with the
  browser's bars).
- Capital and flag rounds on a wide screen are sized from `--half-height` (ADR 0041): a part added above or below the
  halves goes into `--window-rest`, and a name in a prompt needs `nameStyle` to stay on one line.
- On phones the results' map sticks to the top while the log scrolls.

## Globes and drawing

- `start/globeDrawing.ts` `landPath` gives only the shapes on the globe's edge to d3-geo, which is slow. A ring that
  thinning turns round is rewound, or it fills the sphere.
- `inset/`: what depends on the zoom (marks, rings, names) is set on the elements every frame, outside React.
- The inset globe is printed by a worker (`globe/`, ADR 0048), one whole picture at a time; its marks must move
  together with the picture (`shown`).
