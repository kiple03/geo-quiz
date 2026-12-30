# The Daily voyage (ADRs 0067, 0068, 0084, 0086)

`VoyageScreen` at `/voyage` with what is here, `home/VoyageStrip` on the home page, the round at `/play/voyage` in
`game/voyage/`, types and API in `data/voyage.ts`. The days and their pictures come from the server (`docs/voyage.md`).

## What must hold

- Today's country may only come with the arrival (`Voyage.arrival`, null until the round is finished): never its name
  or a picture before. The next ride is unknown until then too, so `Voyage.rest` and `Voyage.left` tell only of
  yesterday's.
- `data/facts.json` is sorted by id, never in the voyage's order. It is loaded only after the round, and a fact a country
  lacks is left out.
- The round's clock never stops, unlike other rounds', also after Log out. It is kept in `localStorage`, one for each
  player and one for a guest (`keptVoyage`, ADR 0079), and
  `loadVoyage` sends a finished one before it reads the voyage.
- A guest's round is saved if they log in the same day.
- Everyone's journal starts on the voyage's first day, missed days included.
- `howto/HowTo` tells players the rules: change it with them.

## Trying it

- `npm run dev` and tests have a made-up week (`data/voyageTrial/`). `?missed`, `?day=2` to `7`, `?sunday=<kind>`,
  `?dayoff` and `?dayoff=2` on `/voyage` give other days of it.
- In tests: `renderApp(path, { voyage })`; `arrive()` stands in for the round, `arrive: undefined` plays the real way.
- jsdom can't see the animations. Look at a change on an iPhone, or in WebKit: most trouble has been Safari's.

## The painting

- `Journey` is plain pictures in a scrolling box, placed in the painting's px (800 high) and moved with the Web
  Animations API: no canvas.
- A painting shows once all of it in view can be drawn, never piece by piece, and what is under it follows. A new picture
  goes in that list (`picturesReady`, `Journey`'s `painted`).
- A new ride goes in `rides/rides.ts` (sheet, seats, speed). `trip.ts` (pure) makes the timetable, `film.ts` the
  animations.
- A balloon, train, steamer or other `craft` (ADRs 0084, 0086) has its pictures from the server; `CRAFTS` has the boxes they are cut to, so
  one that isn't cut like that sits wrong. A submarine's way is 2470 px: about two and a half seconds along the reef (`divePlan.ts`). It is loaded with its own day only, never by `ridePictures`.
- Sundays' dangers (`storm/`) are CSS that moves whole pictures. After the round one great cloud rolls over them
  (ADR 0085): what clears has `data-part="clearing"`, cut off under it by `throughStorm`, so the tower's picture must
  stay solid where the cut is (`CUT` in `storm/passing.ts`). Where the storm begins may be in view in a low, wide window
  (`data-side`): try 1366x620 too.
- At night only the painting stays as it is. Paper things are `day-colours`, dimmed by the variables at the top of
  `VoyageScreen.css`.
- From 900px the page has its wide layout (`WIDE`).

## The journal (`journal/`)

- Safari: every part of the book has a height of its own (`LIFT`), and new pages are drawn out of sight first
  (`drawable`), or they flicker. The cover (`cover-plane`) and the straps are flat pictures of their own: never let
  them cross the pages' strips in 3D.
- `layout.ts` says what lies where, `bookMotion.ts` turns the book, `course.ts` draws the red line.
- A newly missed day is a storm the first time the book is opened (`stormsSeen`).
