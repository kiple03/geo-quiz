# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Paper Globe: a browser geography quiz (country names, capitals, flags, locations). It was
"Geo Quiz" until ADR 0033; the repo, packages, settings and storage keys keep that name. It is a
personal learning project. Repo: `github.com/kiple03/geo-quiz`, default branch `main`.

| Path              | Contents                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------- |
| `frontend/`       | Vite 8 + React 19 + TypeScript 6.0, ESLint, Prettier, Vitest + RTL                          |
| `data/`           | `build.ts` generates `frontend/public/data/` (countries, world map, areas/, flags/, facts/) |
| `backend/`        | Spring Boot 4.1, Java 25, Maven wrapper (ADR 0010). Phase 4: accounts, scores               |
| `deploy/`         | Images, compose file, server setup, deploy and backup scripts (ADR 0033)                    |
| `docs/hosting.md` | How the site is hosted: setup, deploys, restore                                             |
| `docs/voyage.md`  | The Daily voyage's folder: format, adding days (never the real one here)                    |
| `docs/decisions/` | ADRs (`NNNN-short-title.md`). Never rewrite a merged ADR; supersede it                      |
| `docs/backlog.md` | Deferred design items for planned features                                                  |
| `docs/previews/`  | Agreed mock-ups of planned screens, one folder per feature (with its ADR)                   |

## Architecture: static data first (ADR 0001)

Read [docs/decisions/0001-static-data-first.md](docs/decisions/0001-static-data-first.md).

- Country data is generated ahead of time by a script in `data/` and committed as static
  JSON that the frontend loads directly. The backend (Phase 4) is for user data only.
- Keep the JSON schema stable and typed in the frontend. The backend does not serve it
  (ADR 0010 supersedes that part of ADR 0001), but may read the same generated data,
  e.g. to check saved answers.
- The client downloads the whole dataset, so watch its size (especially map geometry).
- Never hand-edit `frontend/public/data/`. Change `data/build.ts` and regenerate.
- Each capital has a `[lon, lat]` in `Country.capitalPositions` (same order as
  `capitals`; note `latlng` is `[lat, lon]`), from Natural Earth's populated places or
  `build.ts`'s hand-kept `CAPITAL_POSITIONS`; the build fails on a capital without one.
- The core game mode is clicking the named country on a world map: Natural Earth 1:10m
  shapes, rendered as SVG with d3-geo (ADR 0002), with zoom and pan via d3-zoom and
  dots for small countries (ADR 0037). Each TopoJSON geometry `id` is a
  `Country.id`; shapes with no matching country are neutral land, never asked about.
  Two kinds (ADR 0042): `world.topo.json`, light, the whole map; `detail/`, finer, a file
  per country (large ones cut into pieces with `cell`s), listed in `detail/index.json`. The
  build fails on a new place (`ALLOW_NEW_PLACES=1` to accept), and on a capital off its
  country's shapes. The world is cut at 168.6° W, not 180° (ADR 0043), so longitudes in these
  files go up to 191.4 and Russia and Fiji are whole; only Antarctica is cut.
- Names that count when typed (ADR 0039) are hand-kept in `build.ts` (`OTHER_NAMES`,
  `CAPITAL_NAMES`, `OTHER_CITIES`, `CAPITAL_OVERRIDES`) and land in `Country.otherNames`,
  `capitalNames`, `otherCities`; `Country.borders` has the land neighbours. All four are left
  out when empty. The build fails on a name that means two countries. The first of `capitals`
  is asked and shown; all of them count.
- Countries and territories (ADR 0027): `Country.isCountry` is true for independent
  places plus Palestine, Taiwan and Kosovo (`build.ts` `COUNTED_AS_COUNTRIES`; 197 of
  them). A round asks only about countries unless `RoundConfig.territories` (in the URL
  as `?territories=on`, only when on); left-out places are neutral land. It is a round
  setting like the answer method: saved with the round, with its own bests; rounds with
  territories are on no leaderboard (ADR 0046).
- The `Country` type and `parseCountries()` in `frontend/src/data/` are shared: the
  frontend uses them, and `data/build.ts` imports them (so imports there need `.ts`
  extensions, since Node runs that code directly).
- Significant decisions get a new ADR in `docs/decisions/` and a row in its `README.md`.
  Fix an ADR freely in the PR that adds it (review findings included); once merged to
  `main`, a changed decision needs a new ADR that supersedes it.

## Frontend structure (ADR 0003)

Keep it modular; new features should be additive. In `frontend/src/`:

- `app/`: all routes (`App.tsx`) and the shared layout (`AppShell`, with `AppHeader`:
  "Paper Globe" with `ui/GlobeMark` (left out on `/`, whose title has the name), then
  the "Main" nav (`DiscoveriesNavLink`, a globe on its stand, and `LeaderboardNavLink`, hills with a flag, both
  hidden when the API can't be reached, and `SettingsNavLink`, a compass rose),
  `auth/AccountNav` and, on the home page only, `IntroLink`, a folded map in the corner that shows the
  intro (`--intro-slot` keeps its place free elsewhere, so no link moves between pages). Pressed again on its page a button leads back to where the player
  was (ADR 0058, `HeaderPageLink`; the rules are in `app/wayBack.ts`, shared with `BackLine`); the footer
  is a colophon crediting the data sources; always one line, every button an icon and
  its word (ADR 0061, `ui/headerIcons`), up to 900px the word under the icon, where the brand is the
  globe with "Home" and logged out there is no Register; a long name is cut with "…" at a fixed width; it stays at the top
  (`app-header--fixed`, ADR 0040), with the waiting round's strip under it, except on the home page, in a round and on screens under
  30rem high, with `scroll-padding-top` keeping focus below it). The router is
  provided by `main.tsx` (BrowserRouter) or by tests (MemoryRouter). `AppShell`'s error
  boundary clears a shown error on every navigation (`resetKey={location.key}`) but
  doesn't remount the screen: a remount on `setSearchParams` would drop the focus from a
  chip the player just picked. It shows `ErrorPage` (ADR 0032): "Run aground" with the
  `Wreck` motif, focus on the heading, the raw message only in closed details, "Try
  again" reloads (`app/reloadPage.ts`, mocked in tests), "Your round is kept" on a play
  page holding one (`useWaitingRound`, so it needs the `AuthProvider` and `GameDataProvider`).
- Ways back (ADR 0052): `app/WaitingStrip` (in the header: the round or map left unfinished,
  the one last kept by `keptAt`; it raises `--header-height`; read both through `useWaitingRound` and
  `useWaitingFill`, which leave out one the data no longer fits, e.g. a country moved region); `app/BackLine` above every page's
  heading but log in's and the like (where the player came from, by the browser's Back, else its
  `parent`, the atlas by default; `app/cameFrom.ts` follows it in `AppShell`, so links carry
  nothing; a new page needs a label in `PAGES`, `app/wayBack.ts`); `app/atlasSearch.ts` `useAtlasSearch` (the
  region for every link home, remembered in the tab); `game/shownResults.ts` (finished results
  show again on Back and reload, by history entry, never saved twice; a new round drops them).
- `screens/`: non-game screens (`MainMenu`, the home page (ADR 0024): title card with
  a scale bar, `home/RegionBook` (ADR 0028; the region is also chosen on start screens and results: the
  left page is a map key, "Pick a region", whose rows are the region radios, each a Rough.js swatch from
  `home/RegionSwatch`, drawn by `keySwatch.ts` (hatched, filled when chosen; stand-in colours painted by CSS),
  the name and its count (described by it, following the territories setting); the
  right page is `home/BookGlobe`, turning to the region in `TURN_MS` with the name
  lettered round the rim, the whole world turning once in `WORLD_SPIN_S`; paths set on
  the elements each frame, not by React; on phones a small open book under a low title card,
  so the first game is on the first screen; on larger ones the card's "Choose a game" button
  goes to the games and the book keeps its height, ADR 0040), then `tileGroups()` as
  tinted tiles (`home/TilePicture`, drawn for the chosen region from
  `home/tileSamples.ts` and `home/atlasSketch.ts`, `ui/RoughBorder`, the best in the
  chosen region and territories setting via `bestAmong`; a round left unfinished with
  that region and setting is pinned to its tile, `home-tile-pin`, and the tile opens its
  start screen, ADR 0029); the home page keeps
  `territories` in its URL and links, so the setting carries to the next game; `NotFound` (off the map; also an unknown
  game, with its own sentence), `LoginScreen`, `RegisterScreen`,
  My scores (issue #53: `ScoresScreen` at `/scores`, the second tab of Discoveries, a contents page: a line per
  game in the home page's groups with its best, the 3 latest rounds;
  `scores/ScoresGameScreen` at `/scores/:modeId`, a record sheet of regions by methods
  (a "Several regions" row once played) then the game's rounds; `scores/ScoresRoundsScreen`
  at `/scores/rounds?mode=`; all share `scores/useMyScores` (rounds 5 more at a time,
  focus to the first new row) and `scores/ScoresParts`; "← My scores" from a game focuses
  its line via `scoresBackState`), `LeaderboardsScreen` at `/leaderboard` (ADR 0063: the
  whole world; `leaderboard/MountainRange`, a mountain per game with who is 1st, then a card per
  home tile: `scenes/GamePicture`, `leaderboard/BoardList` (rank, island, name, time), a dashed "Play" row for a
  player not on it; "← All leaderboards" on a board focuses its game's card via `BackFromBoard`),
  `LeaderboardScreen` at `/leaderboard/:modeId` and `leaderboard/FillLeaderboard`, both on
  `leaderboard/GameBoards`: `RegionScale` (the regions with the player's place on each), `DrawnChoice` for the
  question (changes the mode in the path) and method, `BoardPeaks` (the top three as hills: podium
  order, `aria-hidden`, a new `key` per board so they rise again) in `HillScene`, whose things at
  the sides stay mounted (none below 62rem, `ui/useNarrow`), the list, and "Play"; the last board stays,
  dimmed and `inert`, while another loads (ADR 0040). `leaderboard/scenes/` draws the globes, balloons,
  monuments and ships; they take `--tint` and `--rich` (the game's dark shade, `--rich-*`) from a parent), `SettingsScreen` at
  `/settings` (ADR 0026: the atlas's key, a sample per setting from
  `settings/KeySamples`),
  `AccountScreen` at `/account` (issue #75: the island and name, "On the map since";
  the account's key like the settings page's, an entry each for email and password
  whose button opens its form, one at a time (focus to its first field, back to the
  button once it closes after a change; a form waiting for the server stays open and
  the buttons do nothing meanwhile, so its answer is never lost); deleting in a
  "Restricted area" below);
  `ForgotPasswordScreen`, and the mail link pages
  `ResetPasswordScreen` and `ConfirmEmailScreen`, ADR 0017). Shared: region options in
  `regionChoice.ts`, `format.ts` (game titles, dates, `formatClock` for table times
  "0:23.4", `formatBehind` "+1.4 s", `ordinal` "4th"), `scoresTable.css` (the gazetteer tables: a
  `colgroup` of `scores-col-*`, `scores-wide` columns hidden on phones with
  `scores-narrow` text in their place, `scores-lead` cells with the dotted leader).
  Page motifs (ADR 0018, 0021) in `screens/motifs/`: `Compass` (Log in: spins and the
  card `shake`s when `CredentialsForm`'s `onRejected` fires), `Bottle` (Forgot password:
  drifts off once sent, whatever the server found), `Envelope` (Confirm email: a postmark
  inks in, `postmarkDate` "6 XII 26"), `Edge` (Not found: fixed land from `edgeShape.ts`
  whose coast runs out into a dotted line and hatching under "Terra incognita", in a
  `DegreeFrame`), `Wreck` (the error page: a sea chart whose dashed course runs into a
  wreck in a dotted danger ring, in a `DegreeFrame`; CSS only). Each animates with CSS or the Web Animations API only when
  `motionEnabled()`, and is `aria-hidden`.
- The intro (ADR 0051), `screens/home/Intro`: three cards over the shaded home page, by itself
  once per browser (`settings/intro.ts`; `renderApp` marks it seen unless `firstVisit`) and from
  the header's folded map (router state, `introState.ts`), which also closes it (`IntroContext`). Logged out the last card offers to log in
  (ADR 0058). A step lights the element with its
  `data-intro` and makes everything else `inert` but that button; `introLayout.ts` (pure) says where the card
  goes and how far the page scrolls. `MainMenu` takes the request out of the
  history entry, so Back or a reload doesn't show it again.
- Discoveries (ADRs 0057, 0058, 0059; "My page" in the code): `MyPageScreen` at `/me` (`?map=capitals|flags`), its head and tabs
  (`progress/MyPageHead`) shared with `/scores`, which also has the player (`progress/PlayerLine`). A country is
  `discovered`, `spotted` or `undiscovered` (words in `progress/states.ts`; never "ink"), per globe: countries, capitals, flags.
  `ProgressGlobe` is WebGL 2, in `progress/globe/`: `globePaintWorker` paints the land flat (`paintLand`, in 512-row strips;
  flags placed by `flagPlaces`), `renderer` uploads a strip a frame, shows the globe once all are there and draws only when
  something changed (keep it at 0 frames while still); `marks` (dots, names, sea names, rim) is a 2D canvas over it;
  `drawPlain` is the globe without WebGL 2, or once it was lost in sight more than `RESTARTS` times. `progress/globeView.ts` has the view: zooming stretches the angles from the middle,
  so it stays a globe. Colours are the `--globe-*` tokens; sizes and fading change smoothly, never by a threshold. jsdom
  sees none of it: check a change in a browser, and in the built site (CSP).
  The globe is `aria-hidden`: `RegionList` says all it shows. `data/progress.ts` has `ProgressApi`
  (`useProgressApi()`, `useMyProgress`; tests `renderApp(path, { progress })`, default nothing
  found). `progress/PlayerGlobe` (globe, switch, key and regions) is shared with players' pages, so its words never
  say whose it is. Also `results/GlobeChangesNote` (from the save's `globe`) and `home/BookCounts` under the book's globe, the link there (ADR 0067; logged out "Start your globe").
- Players' pages (ADR 0060): `PlayerScreen` at `/players/:username`, linked from the islands and names in `BoardList`
  (`players/playerLink.ts`; not from the hills, which are `aria-hidden`): `progress/PlayerHead` (shared with
  `/scores`), `players/BestPlaces`, `PlayerGlobe` with "Ida has discovered 27 countries you haven't." The player's own name goes to
  `/me`. `data/players.ts` has `PlayersApi` (`usePlayersApi()`; tests `renderApp(path, { players })`, default no player).
- Daily voyage (ADR 0068; issue #109): `VoyageScreen` at `/voyage`. `data/voyage.ts` has the types and
  `VoyageApi` (`useVoyageApi()`, the server's in `data/voyageApi.ts`). Tests get a made-up week (`data/voyageTrial/`,
  whose `arrive()` stands in for the round; `renderApp(path, { voyage })`, with `arrive: undefined` for the real way),
  and so does `npm run dev` with the test addresses below. `game/voyage/`: `VoyageRoundScreen` at `/play/voyage` (ten
  questions of different games, drawn by `game/RoundQuestion`, shared with `RoundView`; its clock never stops),
  `keptVoyage` (the round in `localStorage`, played or finished), `loadVoyage` (sends a finished one first, else
  reads the voyage), `useVoyage` (for the home page too), `voyagePlace` (whether the home page keeps a place for it), `pickRound` (only for `voyage-rounds.mjs`, docs/voyage.md).
  `Voyage.arrival` is today's result, null until the round is finished; right after it (`isArriving`) the way there
  is shown once. The way in is on the home
  page (ADR 0067): `home/VoyageStrip`, in a frame of its own between the title card and the book. `voyage/Journey` is plain pictures in a
  scrolling box, placed in the painting's px (800 high), moved with the Web Animations API: no canvas. Today's
  country may only come with the arrival, after the round: never its name or a picture before. `voyage/journal/`
  is the player's book (a dialog over the page): `Journal` opens it to look through or, after the round, for the
  player to press today's stamp (the results show once it shuts); `bookMotion` turns it (3D CSS), `layout` says what
  lies where. Safari: every part of the book has a height of its own (`LIFT`), and new pages are drawn out of sight
  first (`drawable`), or they flicker. The cover (`cover-plane`) and straps are flat pictures of their own: never let them cross the pages' strips in 3D.
  Everyone's journal starts on the voyage's first day: missed days, and those before the player joined (`early`), have
  grey stamps; a newly missed one is a storm the first time the book is opened (`VoyageDay.storm`, `stormsSeen`).
  A month starts on a new page (`weeksOf`), coming days are question marks, and `course.ts` draws the red line from stamp
  edge to stamp edge (`VoyageStamp.outline`). `/voyage?missed` is the same week after two missed days,
  `?day=2` to `7` an earlier day of it.
  After the round: the leather `AboutTag` hanging from the painting, the score, and from 900px `AnswerSign`, the ten answers
  (`VoyageArrival.answers`) as boards of a signpost.
  A logged-out player gets `LoginNote`: their round is saved if they log in the same day. `VoyageBoard`'s painting
  (`scenes.ts`) has the places nobody has taken as pen drawings, a picture per number of players (`sea-1.webp`).
  "About Kenya", the tag, opens `voyage/about/AboutPage`: facts from `data/countryFacts.ts` (a file
  per country, hand-kept in `data/facts.json`, sorted by id: never in the voyage's order; loaded only after the round), a map
  and a size drawing made from the map's shapes (`countryView.ts`, pure). A fact a country lacks is left out.
  At night only the painting stays as it is: the page is dark, a lantern shines behind the leaderboard's figures, and paper things
  (`day-colours`) are dimmed by the variables at the top of `VoyageScreen.css`. Loading: a painting shows once all of it in view can be
  drawn (`picturesReady`, `Journey`'s `painted`), never piece by piece, and what is under it follows; new pictures go in that list.
  A player without yesterday (`joinsToday`) sees no crew before the round; after it `lastPart` of the way is shown, out of the mist.
  A day's `veil` (null for none) is the mist before it, over the crew, on the page and the home strip; it drifts while in sight.
  Rides (`voyage/rides/`): before the round the crew rests where `Voyage.rest` says, on yesterday's ride, and mist hides the
  rest; `VoyageArrival.way` (a `Stretch` per ride, or on foot) is the way on, so the next ride is unknown until then.
  `trip.ts` (pure) makes the timetable, `film.ts` turns it into animations of `Crew`'s pictures, `rides.ts` has a ride's sheet,
  seats and speed: a new ride goes there. Rides that were left stay (`Voyage.left`).
  Sundays: `Voyage.danger` (`voyage/storm/`: `sea`, `sand`, `snow`, `rain`, after yesterday's country) lies over the painting,
  the page and the home strip until the round is done, all CSS moving whole pictures; `throughStorm` in `Journey` clears every
  `data-part="clearing"` in step. It earns a day off (`daysOff`), a ticket in the journal, used by itself for one missed day
  (`dayOffUsed`). Try them with `?sunday=<kind>`, `?dayoff`, `?dayoff=2`. From 900px the page has its wide layout (`WIDE`).
- `ui/`: shared components used across screens and the game (ADR 0018, Components):
  `ChipPicker` (radio chips), `ScaleBar` (the round's progress and `auth/PasswordScale`
  under new-password fields; `aria-hidden`, the text nearby says it), `Ink` (ADR 0063:
  hand-drawn marks behind the text of a parent with `ink-holder`: `row`, `word`, `box`, `dashed`; gold only for a 1st
  place; Rough.js's generator (`ui/loadRough.ts`, in components via `ui/useRoughGenerator`, shared with
  `RoughBorder`, the home tiles' hand-drawn dash-dot border and hatching), lazy-loaded in its own
  chunk; inks in once with CSS, so it follows the animation setting), `SeaChart` (compass roses
  and their lines, the leaderboards' background),
  `ContourPaper` (contour lines, spot heights and a lettered grid from seeded noise,
  `contourTerrain.ts`, with d3-contour lazy-loaded in its own chunk; terrain from the
  page's path; lines in 1024px strips, each its own SVG, so only those in view are
  painted; a page that grows gets new strips (debounced), a new width builds them all;
  draws in when a page first shows with animations on, still drawing in if the page
  grows meanwhile; the dash is each level's longest ring, because it starts again on
  every ring; spot heights and row numbers only in the margins beside the content, so
  none on a phone; `water` (the home page only) fills the ground below `SEA_LEVEL` as
  sea and lakes, a fixed height so strips meet, and keeps the lines stronger: elsewhere
  they are faint behind the text, issue #75), `Island` and `IslandMark` (the player's island from their name,
  `islandShape.ts`: seed = lower-cased, trimmed name, one of `rose`, `ochre`, `sage`, `lilac`; the
  coast never touches the field's edge; `Island` draws in on every new name (Register as
  it is typed, lettered with the name and highest point; the account page);
  `IslandMark` is the largest piece of land's coast alone, the player's mark in the
  header's menu and every player's on the leaderboards, ADR 0055; shapes are cached by name). d3-contour
  loads through `ui/loadContours.ts` for all of these. `Glide` (ADR 0040: a box that
  glides to its content's new height, `glideHeight.ts`, one observer for all, outer boxes
  follow inner ones; put anything that appears or grows in one, or reserve its height).
  Lazy chunks load with `ui/lazy.ts`
  `loadOnce` (a failed load is tried again on the next call). `CornerGlobe` (the game
  pages' calm background: a faint orthographic globe, the same everywhere, in the corner
  of `GameScreen`'s `.round-card`, which clips it) and `DegreeFrame` (a map's degree
  bars, measured to its content so each side divides evenly; round the round's map, the
  inset and results maps and the not found plate). `useBoxSize` measures a box (whole
  px, same object until it changes) for the maps drawn to their size.
- `game/modes/`: one folder per game mode, listed in `registry.ts`; each mode has a
  `description` per answer method (`descriptions`). `tiles.ts` (ADR 0024) puts every mode
  on one home tile (reverse pairs share one): group, tint (neighbours differ), picture,
  start layout. A new mode needs a registry entry and a tile, nothing in the screens.
- Start screens (ADR 0024), `game/start/`: `StartScreen` at `/games/:modeId` (a tile opens
  its first mode's): rows Question (a tile's modes; keeps the method where offered) and
  Answer by (`AnswerChoice`: a row also for one method), in the URL, then Countries (`CountriesChoice`, ADR 0027: "46 countries" /
  "All 51, with territories", counted from the mode's pool for the region, the
  territories named above), then "After a right answer" (the speedrun setting, not in the URL); above them the region, `game/RegionPicker` (ADR 0051: a row of
  chips with the book's swatches; also on Fill the map's start screen and its end); the best for exactly these settings
  (`usePlayerBests` + `bestFor`, logged in only); "Start the round" links to
  `/play/:modeId` with the same search. A round left unfinished (`useWaitingRound`, ADR 0029) with these settings replaces it with "Go on with the round" and "Start a new
  round" (drops it first), under where it stands; other start screens say starting drops it. `RegionGlobe` faces the region's
  `Region.centre` (it doesn't turn), tinting its countries or marking
  capitals; shapes thinned to a point per degree in `globeDrawing.ts` (a ring that
  thinning turns round is rewound, else it fills the sphere). `Specimen` (flag games)
  renders the mode's own `Play`, `inert` and `aria-hidden`, with a question built by the
  mode from a seed per region: a `Play` must never add global listeners or take focus.
  A mode marks its main answer input with `data-autofocus`; `RoundView` moves focus
  there after each question (ADR 0005). The map is keyboard-playable through
  `WorldMap` (`description`, `nameOf`, `focusTarget`). `RoundView` shows the progress (a
  stretched `ScaleBar`, "Question N of M", the score for screen readers only) and puts
  Next under the question; the map mode's parts join its grid (`display: contents`). Every answer waits for Next (focused), so the
  player can study the map; `RoundConfig.autoAdvanceMs` moves on by itself after a right
  answer: `GameScreen` sets it from the speedrun setting (`settings/speedrun.ts`, 1000 ms
  when on, off by default, not in the URL). A round's time is how long its questions were
  asked (ADR 0026): each `AnswerRecord` has `askedAt`, and `RoundResult.durationMs` (the
  engine's `answeringTime`) is the sum of `answeredAt - askedAt`; use it, never
  `finishedAt - startedAt`.
- Leaving a round (ADR 0029): `ActiveRound` keeps the round being played in the tab after
  every change (`keepPlayingRound`), so `/play` with the same settings goes on with it
  (same question and score, a new round id, so a duplicated tab never saves under the
  same; `RoundView` `resumableRound`), also after a reload. Leaving while a question is
  asked (unmount, `pagehide`) notes `leftAt`, and on return the engine's `resumeRound`
  moves `askedAt` later by the time away; hiding the tab is not leaving (it notes the
  time only in case the tab is discarded, and takes it back when shown). `GameScreen`
  waits for the session before a round with a known player goes on (5 s at most; if the
  answer then names someone else, `RoundView` gives them a new round). A mode's `Play`
  must show feedback from its props alone, as it may mount mid-answer; `firstShown` is
  the first question shown since the round came on screen (a map starts on its area).
- A round fits on one screen (ADR 0036): `.app-main:has(.round)` is at least
  `100svh - --header-height`, and the map (or the inset on phones) has the `1fr` row. Map
  rounds (`MapClickPlay.css`): wide screens have the question in a column beside the map,
  upright ones above it. Everything else has reserved heights, so nothing moves while
  answering. Check a change to a round at 375×640 and 1280×650 (a phone's and a laptop's
  screen with the browser's bars). `WorldMap` fills its container; `useMapZoom` fits views to
  all of the frame (`visibleExtent`), and fits the home view again when the frame changes.
- Scrolling (ADR 0036): `app/pageScroll.ts` (`usePageScroll`, in `AppShell`) opens links at the
  top, puts the page back on back, forward and reload (but a round opens at the top), and leaves it alone for a setting in the
  URL, so settings must navigate with `replace: true`. Move focus with `ui/focusInPlace` (no
  jump), never `autoFocus`, for anything far down a page.
- Capital and flag questions (ADRs 0025, 0038): `GameMode.inset` (`country`, or
  `capital` to mark and name it) makes `RoundView` draw `game/inset/InsetMap` beside
  the question, once per round, outside `Play` (so never in a `Specimen`). The mode's
  root has `round-question` (`display: contents` in `.round--inset`): its prompt spans
  the card, the input, feedback (after the input) and Next go on the left. On a wide
  screen (ADR 0041) the round is a centred window: input and globe are equal halves, level at
  both ends, all sized in CSS from `--half-height`, with feedback and Next in one row below; a
  part added above or below them goes into `--window-rest`, and a name in a prompt needs
  `nameStyle` (`game/nameStyle.ts`), sized by its length to stay on one line. On upright phones the map goes between
  the prompt and the input. Heights are
  reserved (feedback, Next, a flag's name line). While asking it is `InsetGlobe`, turning
  8 s and resting, the same whatever the answer is; answered, the globe turns to the
  country (after a miss the one picked), then the flat map takes over (`flatFor`), glides
  in, after a miss across to the answer, which pulses. From the answer on the player can
  zoom and move it (`useInsetZoom`, px; buttons `map/ZoomButtons`, shared with `WorldMap`);
  taking hold of it (`explore`) stops the sequence and the speedrun timer. `place` puts
  everything that depends on the zoom (marks, rings, hatching, the capital's name) on the
  elements every frame, outside React. `marks.ts`: what is marked, as on the map game's
  map. It zooms to `targetView` (the largest part's `labelBounds`, in capital games the
  part with the capital and the capital itself (`partBoundsAt`), at least 25 map units
  across). Globes are drawn by `start/globeDrawing.ts`: `landPath` gives only shapes on the
  globe's edge to d3-geo, which is slow. `MultipleChoice` keys turn ✓/✗; the label line of
  a picture option is always there (a no-break space while asking); it has no box, so its marks
  and focus ring go round the picture.
- Small countries (ADR 0037): `map/smallCountries.ts` (pure, no DOM) decides who is small
  (largest part under 12 500 km² on the globe), lays out the dots (`layoutDots`: screen px,
  they shrink, then join in a crowd mark) and what a click means (`pickCountry`: a country,
  or a closer look where it could be several, never a guess). `WorldMap` has one click
  handler on the SVG; dots and crowds take no pointer events and are placed outside React on
  every zoom frame (`updateOverlays`). `data-pointed` marks what a mouse click would answer;
  `PointedPicture` shows a country that runs off the screen, never its name. The first
  question starts on the region's view; the next zoom out from where the last ended to at most 1.5
  times it (`nextQuestionView`, ADR 0062), never depending on what is asked.
- Round the world (ADR 0043): the flat maps are on Miller's projection, cut in the Bering Strait
  (`map/worldEdge.ts`), and repeat every `MAP_WIDTH` units. The zoomed layer holds two copies
  (`data-copy`), so a test or script that looks for a shape finds it twice; the second is hidden
  when out of view, and `map/cull.ts` hides shapes out of view. Never compare two map `x`
  directly: use `map/wrap.ts` (`nearestX`, `shortWay`, `unionBounds`). Views are brought back to
  the first copy when drawn. A `GeoBox` across 180° has an east over 180 (Oceania's frame). Only
  Antarctica has a `coast` of its own (`MapShape.coast`), as its cut gets no outline. What is
  done on every drag frame must stay cheap: `updateOverlays` returns early unless the zoom changed.
- Map detail (ADR 0042): `data/detail.ts` loads the files (`detailLoaders`; `setupTests.ts`
  makes them fail, so tests see the map's shapes unless a test spies on them);
  `map/detail.ts` is pure: the zooms in screen px per map unit (`DETAIL_LOAD_PX`, `SHOW`,
  `DROP`), which files a view needs, projection, `shapeFills` (a cut country is its own path
  clipped outside the loaded cells, plus the pieces, with their `coast` drawn over them) and
  `countryDetail(id)` (GeoJSON in degrees, for other maps). `map/useMapDetail` (in `WorldMap`
  and `InsetMap`) fetches while zooming, makes paths only while the map is still (an idle
  moment per file, or a drag loses frames), and swaps everything in view at once when a
  gesture ends, fading copies of the old shapes. Detail paths keep `data-id`, so clicks and
  marks work on them. Everything measured stays on the map's shapes (dots, label points,
  views), except "N km off", measured on the asked country's detail when it's there.
- The map round (ADR 0018, Quiz page): `onCountryClick(id, point)` gives where the
  player clicked in viewBox units (a keyboard answer: the country's `labelPoint`); the
  mode keeps it and passes `WorldMap` an `answer` (pin, and for a miss the dashed line to
  the nearest edge with "N km off" from `map/distance.ts` `missDistance`: on the globe, to
  every part of the country, never under 1 km, 8 compass points). The answer mark is
  drawn outside the zoomed layer in screen px (`placeAnswerMark`), and the map's own
  hatch patterns are scaled by the zoom, so both keep their size. The answer's border
  inks in with `pathLength=1` and fill mode `backwards` (solid again once done, at any
  zoom). Pointing hand while answering; `data-panning` (set by `useMapZoom`, not a class:
  React owns the SVG's class) gives the grabbing hand only while dragging.
- Paper map (ADR 0048), `map/paper/`: every flat map (`WorldMap`, `FillMap`, `InsetMap`,
  `RoundMap`) renders two layers of `usePaper(land)`, under and over its SVG, and
  calls `paper.move(view, size)` on every view, `hold` and `settle` round gestures. Under the
  land: grid, sea glow, coast (its outer half shows), the sea's names (`seaNames.ts`, elements;
  never a country's name); over it: land glow, stains and grain. Drawn by a worker
  (`paperWorker`, `drawPaper`) for more than the view; while the map moves the drawing is only
  moved along (`sheet.ts`). Never draw on the page's own thread, or a drag loses frames. `land`
  comes from `landOf(shapes, detail)`; in hard Fill the map from the blank land, so no border
  shows. Colours are the `--map-*` tokens, read when drawing. jsdom has no workers: no paper there.
  Until its first drawing a map is hidden (`data-paper-waits`, only the sea shows), then fades in;
  `onWaited` takes that time off the question's clock.
  The capital and flag globe (`InsetGlobe`) is printed too, by `game/globe/`: `printGlobe` has
  its own worker draw one whole picture (`drawGlobe`) at a time, the newest asked for; marks and
  ocean names stay in the SVG and move in `shown`, with the picture. The other globes are plain.
- `game/engine/`: the mode-agnostic round engine (pure, no React).
- Fill the map (ADRs 0044, 0047): a game of its own in `game/fill/`, not a mode (no
  `RoundView`, no registry entry): `/games/fill-the-map` (`FillStartScreen`), `/play/fill-the-map`
  (`FillScreen`, `FillPlay`), `/scores/fill-the-map`, `/leaderboard/fill-the-map`, routes before the
  `:modeId` ones; `region` and `map=hard` in the URL (`fillSettings.ts`). `fillGame.ts` is pure:
  typed text → found / already / territory / elsewhere / waits (a name that begins a longer one not
  yet found counts after `WAIT_MS` or Enter; `readClose`: Enter on a close spelling, by
  `spelling.ts`, shows the right one, which Tab fills in), the clock (starts at the first letter, `atMs` at least
  `MIN_GAP_MS` apart, as the server checks). `FillMap` is built from `WorldMap`'s parts; hard mode
  draws all land as one merged path (greyer outside a region game's region), so unfound countries
  have no `data-id`, hover or name; `FillMapPointer` letters the name on the found one pointed at and lifts it;
  the found flags are on a `FlagBoard` (names, lifts on the map): `WorldFlags`, a row per region that opens,
  or a region game's `FlagPanel`, with `UnknownLand` for the hidden. `FillScreen.css` has layouts for
  phones upright and sideways (`PHONE` in `FillPlay`). Kept in
  the tab in its own slot (`keptGame.ts`, `geo-quiz.fillGame`: `playing`, or `finished` for saving
  after a login), not `pendingRound`. Its tile is `fillTile` in `tiles.ts` (`isFillTile`; code that
  lists a tile's modes skips it), drawn by `home/FillHomeTile`. API in `data/fillResults.ts`
  (`useFillResultsApi()`; tests `renderApp(path, { fill })`, default `fakeFillResultsApi()`),
  bests by `game/fill/useFillBests`; the end saves by itself (`FillSaveNote`) and tells the place on
  the map's board: a board per region and map (ADR 0054, `screens/leaderboard/FillLeaderboard`,
  links with `fillBoardLink`).
- States and counties (ADR 0069): a game of its own in `game/areas/` on Norway's counties and the US states, in the
  group "Other modes": `/games/`, `/play/`, `/scores/` and `/leaderboard/states-and-counties`, with `country=us`
  and `game=find` in the URL (`areaGames.ts`). Find it asks every place once (`AREA_WORDS` has the counts). Not in the registry nor `homeTiles`. `AreasScreen` plays it with
  the countries' own parts (`FillPage`, `RoundScreen`): `areaGameData` makes places into `Country`s, `GameData.areas`
  says it is this game, and `resultsApis.ts` puts its API (`data/areaResults.ts`; tests `renderApp(path, { areaResults })`)
  in place of theirs. `MapPanels` lays out a country's maps (Alaska and Hawaii in boxes, by container query).
  A map's projection is its topology's `plane` (`map/planes.ts`); only the world `goesRound` and has detail files.
- `game/setup.ts`: shared round filters (`RoundConfig.regions`, `territories`) applied to every
  mode's pool. Put new cross-mode filters here, not in a mode.
- `game/settings.ts`: round settings in the URL (`/play/map-click?region=europe`),
  parsed on top of `defaultRoundConfig(modeId, answerMethod)`; `game/regions.ts`: the regions the menu
  offers, with their map frames (ADR 0006), globe centres and tints (`Region.tint`,
  `WORLD_TINT`). Each country has one region, the source's (Turkey is in Asia, Russia in
  Europe, ADR 0050). Modes get the config via `PlayProps.config`.
- `game/choice/`: shared multiple-choice parts (ADR 0007): `buildChoiceQuestions`
  (options are country ids, no repeated labels, optional `conflicts`; wrong ones are drawn
  from nearby: land neighbours and the subregion, at least 6, in the region, and no territories
  unless the round has them, ADR 0039) and the `MultipleChoice` component (options can show `content`, e.g. a
  flag, with a neutral `askingLabel`). Used by both capital modes and both flag modes.
- Flags (ADR 0008): one SVG per country in `public/data/flags/<id>.svg`, from a pinned
  flag-icons package, shown with `<img>` via `CountryFlag`/`FlagImage` in `flags/`. The
  rules (no flag, shared flags, look-alikes, flags that aren't rectangles, shown with
  no frame) are in `data/flags.ts`, shared with the build. A flag may go next to a
  country's name, never where it would give the answer away (e.g. not on capital
  options).
- `data/`: the only place that knows where data is loaded from. Datasets (`Datasets`
  in `load.ts`: `countries`, `world`) load separately, on first use, and stay cached
  (ADR 0007). A mode lists what it needs besides the countries in `GameMode.datasets`
  and reads it with `requireDataset(data, id)`; `GameScreen` also loads `world` for
  every round (inset and results maps, ADR 0025; if only it fails, the round goes on
  without them). Tests pass `fixtureLoaders` or
  `renderApp(path, { loaders })`.
- API calls (ADR 0011) go through `data/api.ts` (`apiFetch`: same-origin JSON, the CSRF
  header on every non-GET, problem details → `ApiError` with `status`, `fieldErrors`,
  and `reachedApi: false` when something other than the API answered, e.g. the dev proxy
  with the backend down). `data/auth.ts` has the account calls behind `AuthApi`; tests
  pass `renderApp(path, { auth })` (default `fakeAuthApi()`: nobody logged in).
- `auth/`: `AuthProvider` asks `GET /api/session` once at startup; `useAuth()` gives
  `state` (`loading` / `unavailable` / `anonymous` / `user`) and `login`, `register`,
  `logout`, `deleteAccount(password)`, and `sessionExpired()` for a 401 from a call that
  needs a login (the session ended on the server: show the player as logged out).
  `unavailable` (API unreachable, or no answer in 5 s; a late one still counts) hides the
  account links (`AccountNav` in the header);
  the game never needs the API. `AccountNav` (ADR 0018): logged out, "Log in" and an
  outlined "Register"; logged in, the name (with their `IslandMark`) is a disclosure
  button, not an ARIA menu, opening Account, Log out. Escape (listened for on
  `document`: Safari doesn't focus a clicked button) and picking a page from it (a plain
  click, not one that opens a new tab) close it and put focus on the name; a click outside
  it, Tab out or any navigation close it and leave focus alone (it is open for one
  `location.key`, and only while logged in). A click outside that lands in `main` only
  closes it, so it never answers a question: the click of that pointer gesture is
  swallowed, and nothing after it (the swallower goes right after the pointerup, at a
  pointercancel, or at the next pointerdown); a failed logout opens it again to show the
  error; if the session ends with focus in it, focus goes to "Log in". Closed it is
  `hidden` and `inert`; the fold back still shows thanks to `display` with
  `allow-discrete` and `@starting-style` (`app/AppHeader.css`), so no timers. Tests
  open it with `test/accountMenu.ts` (`openAccountMenu`, `logOutFromHeader`).
  `CredentialsForm` is the shared login/register form (`onValuesChange` grows the
  Register island, `onRejected` turns the Log in compass); `rules.ts` mirrors the server's
  account rules (also the email format); links to
  `/login` and `/register` carry `authLinkState(location)` so the form returns the
  player there. `AccountForm` is the small form the ADR 0017 screens share.
- Email and password (ADR 0017): `data/account.ts` has `AccountApi` (account details
  with `createdAt` and `roundsSaved`,
  set/remove the address, change the password, and the public reset and confirm calls),
  got with `useAccountApi()`; tests pass `renderApp(path, { account })` (default
  `fakeAccountApi()`: Ann, no address, everything works). Mail links carry the token
  in the fragment (`/reset-password#token=...`); `screens/linkToken.ts` reads it once
  and takes it out of the address bar. A reset doesn't log in: it goes to `/login` with
  the username filled in (`passwordResetState`).
- Answer methods (ADRs 0022, 0023): `RoundConfig.answerMethod` (`click`, `pick`, `type`),
  each mode's `answerMethods` (default first; `defaultAnswerMethod(modeId)` in
  `game/settings.ts`), kept in step with the backend's `round/GameModes` by
  `GameModesTests`. Each method has its own boards and bests. In the URL as `?answer=type`
  (only when not the default); `roundSearchFor` writes it only when given `modeId` too,
  and `leaderboardLink(modeId, method, regions)` keeps it. Typing: `Play` calls
  `onTypedAnswer(text)`, `RoundView` asks the mode's `matchTyped` (required with `type`)
  for the country it names; `AnswerRecord.answer` is that country, or '' when it named
  none, with the text in `typed`. The spelling rule is `game/typing/typedKey.ts` (only the
  letters count: not case, accents, spaces or punctuation; no help with misspellings), the
  names that count are `game/typing/names.ts` (both shared with `data/build.ts`, ADR 0039); the field is
  `game/typing/TypedAnswer` (Enter answers on release). The typed map game marks the
  country (`WorldMap` highlight `asked`; `revealIds` brings a main part into view) and
  the player names it.
- Saved rounds (ADRs 0012, 0022): `data/rounds.ts` has `RoundsApi` (`save(roundId,
result)` → `{ round, place, globe }`, the player's `BoardPlace` on the round's board or null;
  `listMine({ before, modeId })` for a page of rounds plus `next`; `bests()`, one
  `SettingsBest` per mode, method and regions, which `bestsPerMode`, `roundTotals` and
  `bestFor` sum up); it converts a `RoundResult` to the API body (ISO times, no score) and back. Screens get it with
  `useRoundsApi()` (`data/roundsContext.ts`, the real API by default); tests pass
  `renderApp(path, { rounds })` (default `fakeRoundsApi()`: saving works). `RoundView` makes the round id once (`randomUuid()`, also on plain HTTP), so
  a retry or StrictMode never saves twice; `game/RoundSaveNote` on the results screen
  saves a logged-in player's round by itself in an `aria-live` note (not
  `role="status"`, which the modes use), with the place on its board ("That puts you
  4th on the Europe leaderboard"), and never takes focus from "Play again".
  `ResultsView` (ADRs 0018, 0025): score and time as the title (the heading's name is
  "Round complete: 7 of 10 right in 0:41.3"), the full scale bar, `results/RoundMap`
  (every game; asked countries numbered on their largest part; replayed with CSS
  delays from `--i`) beside the log (rows focusable; pointing or focus picks out the
  same question on both via one `active` index; a click, a tap or Enter selects it, so it
  stays; on the map a tap goes to the nearest number; on upright phones the map sticks to
  the top while the log scrolls), "New best" (`results/newBest.ts`,
  against the bests `RoundView` reads when the round starts; the save waits for them,
  `RoundSaveNote` `ready`; shown once saved), then
  the region for the next round (`RegionPicker`; another one than this round's puts it in the
  URL, which starts a new round), "Play again", "Back to the atlas", "Leaderboard".
  A logged-out player is told the place the round would have (`LeaderboardsApi.wouldRank`,
  ADR 0040; left out for a round on no board or if it can't be had).
  A logged-out player's round is kept in `sessionStorage` (`game/pendingRound.ts`, one
  slot, shared with the round being played: `kind` `finished` or `playing`, ADR 0029);
  one whose save got a 401 is kept for that player only. `CredentialsForm`
  returns with `BACK_FROM_AUTH` router state; then `GameScreen` shows the kept round
  again (same mode, method and regions) instead of a new round, and the note saves it under its
  own id. It is dropped once saved or rejected (400), on "Play again", and whenever a
  new round starts. `setupTests.ts` clears
  `sessionStorage`.
- Leaderboards (ADRs 0014, 0022, 0046, 0063): `data/leaderboards.ts` has `LeaderboardsApi`
  (`boards()` for the first page, `board(modeId, method, region)`, region null for the
  world, `ranks(modeId, method)`: the player's rank per region, logged in only), got with `useLeaderboardsApi()`;
  tests pass `renderApp(path, { leaderboards })` (default `fakeLeaderboardsApi()`: every
  board empty). `LeaderboardScreen` takes the region and answer method from the URL like
  `/play` (`game/settings.ts`, `leaderboardLink(modeId, method, regions, territories)`:
  undefined for several regions or territories, which are on no board; `?territories=on`
  is ignored there). The start screen says rounds with territories are
  on no board, and the results' note too. A game's My scores page
  splits its record sheet by the setting (chips once played with territories; without
  `?territories=` it opens on the one the player has played, so rounds saved before
  ADR 0027, all with territories, don't look gone). The header's `LeaderboardNavLink`
  (always `/leaderboard`) and the results' "Leaderboard" link are hidden when the API
  can't be reached.

- Atlas look (ADR 0018): tokens in `index.css` (`--color-paper`, `ink`, `muted`, `line`
  (decoration only), `frame`, `red`, `ok`, `found`, `you` + `on-you`, `water`, `sheet`,
  `--tint-*` (rose, ochre, sage, lilac, amber, sky), `--hatch-ok`/`--hatch-wrong`); `.lettering` (Roboto Serif, wide spaced
  capitals; h1/h2 get it), `.note` (its italic), `.figure` (Archivo wide, tabular).
  Roboto Serif is loaded without its optical-size axis (ADR 0019). Paper
  grain is `body::before`, under the content. `AppShell` lays contour paper on the
  full-width `.app-sheet` (between header and footer) on every page but a game's
  (`/play/<mode>` or `/games/<mode>` of a mode that exists): game pages stay calm; `/me` and `/scores`
  and players' pages have old paper instead (`app/OldPaper.css`, ADR 0059), the leaderboards a sea chart (ADR 0063). SVG hatch patterns:
  `app/HatchPatterns.tsx` (`url(#hatch-ok)`), drawn in user units, so they would thicken
  on a zoomed map; `WorldMap` has its own, scaled with the zoom. The CSS
  hatch tokens are declared on every element, so they take locally set colours.
  Buttons (`index.css`): `.button--map` (red frame with ticks) only to start a round and
  for "Play again"; `.button--primary` (solid ink) for forms; `.button--danger` (red
  outline) for removing and deleting. The favicon (ADR 0030) is `public/favicon.svg`, a
  globe worked out once with d3-geo (night colours under `prefers-color-scheme`, the
  browser's, not the theme setting), and `public/favicon-32.png` rendered from it: change
  both together. The home-screen icons (`apple-touch-icon.png`, `icon-192.png`,
  `icon-512.png`, `icon-maskable-512.png`) and the share image `og-image.png` (ADR 0031)
  are the same globe, drawn finer and committed as PNGs; redraw them with the ADR's
  settings. Forms are ruled cards (`auth/auth.css`): fields on
  a rule; screens with one form add `auth-screen--card`, the account page has none.
  A one-time note ("Your account was deleted.") is a `.stamp-note` (`index.css`, issue
  #75): a rubber stamp with its caption in `data-stamp` (hidden from screen readers by
  `content: attr(data-stamp) / ''`), green, or `stamp-note--red` for a loss. (ADR
  0018's "rubber stamps were rejected" is about the Confirm email postmark only.)
- Page titles and meta (ADR 0031): each screen puts a `ui/PageTitle` beside its heading,
  titled with `ui/titles.ts` `pageTitle(...parts)`: the heading, then " — Paper Globe"
  (`Find the country · Europe — Paper Globe`); game pages name the round with
  `game/roundTitle.ts` `roundTitleParts` (also the game page's heading); the results
  are `over` it with the score first; the home page has `HOME_TITLE`, name first.
  `index.html` has the home title, the one description, `og:`/`twitter:` tags for link
  previews (one card for every page) and two `theme-color` tags (light and dark device)
  in the paper, set for the theme setting by its inline script and `settings/theme.ts`
  `THEME_COLORS`; `public/site.webmanifest` repeats the description.
  `app/indexHtml.test.ts` keeps these in step. `og:image` is made absolute by
  `VITE_SITE_URL` (empty in `frontend/.env`, set when the web image is built).
- Privacy page (ADR 0033): `PrivacyScreen` at `/privacy`, linked in the footer. It is a
  promise: a new stored field, provider or keeping time changes it, and its date.
- Theme setting (ADR 0020): day by default; `settings/theme.ts`, `day` / `night` /
  `device` in `localStorage` (like the animation setting), chosen on the settings page
  (ADR 0026; each setting is a `settings/storedChoice`). `data-theme` on `<html>` sets `color-scheme` in `index.css`, so
  the `light-dark()` tokens follow it (a part always in the day's colours, like the voyage's paper things, takes the class `day-colours`: `color-scheme` alone doesn't work in the built CSS); an inline script in `index.html` sets it before
  the first paint (same key and values). Night-only CSS goes under
  `[data-theme='night']` and under `[data-theme='device']` in
  `@media (prefers-color-scheme: dark)`; never read `prefers-color-scheme` alone.
- Animation setting (ADR 0018, Motion): `settings/motion.ts`, `device` (default:
  reduced-motion preference) / `on` / `off` in `localStorage`, chosen on the settings
  page. CSS reads `data-motion="on|off"` on `<html>` (off zeroes every
  transition and animation, so keep end states with `animation-fill-mode`); d3 code
  asks `motionEnabled()`; components `useMotion()`. Every new animation must follow it.

Known follow-ups for planned features are in `docs/backlog.md`; check it before starting them.

## Commands

Node 24 (`.nvmrc`). The developer is on Windows (PowerShell or Git Bash). Run from
`frontend/`:

```sh
npm install
npm run dev            # http://localhost:5173
npm run lint           # ESLint
npm run format         # Prettier write; format:check to only check
npm run typecheck      # tsc -b
npm test               # Vitest watch mode
npm run test:run       # Vitest single run
npx vitest run src/App.test.tsx        # one test file
npx vitest run -t "name of the test"   # tests matching a name
npm run build          # tsc -b && vite build -> frontend/dist
```

Vitest runs in jsdom with globals enabled; `src/setupTests.ts` loads jest-dom matchers.

Before suggesting a commit, run the full CI sequence locally:
`npm run lint && npm run format:check && npm run typecheck && npm run test:run && npm run build`.

Dataset, from `data/` (not part of CI; see `data/README.md`):

```sh
npm install
npm run build          # node build.ts: downloads pinned sources to .cache/, writes frontend/public/data/
npm run typecheck      # tsc --noEmit
```

Regenerating should leave `git status` clean unless the script or sources changed.

Backend, from `backend/` (Java 25; `.\mvnw.cmd` in PowerShell, `./mvnw` in Git Bash):

```sh
./mvnw spring-boot:run   # http://localhost:8080/api/health; Vite proxies /api to it
                         # mail it sends: http://localhost:8025 (Mailpit)
./mvnw verify            # compile, test, package, Spotless check (what CI runs)
./mvnw spotless:apply    # format Java (google-java-format)
./mvnw test -Dtest=HealthEndpointTests   # one test class
```

## Backend (ADR 0010)

- Every endpoint lives under `/api`, the one prefix the Vite dev proxy forwards.
  `web/ApiPathConfig` adds it to every `@RestController`, so controllers map paths
  without it (`@GetMapping("/scores")` → `/api/scores`). Actuator is moved there too,
  with only `health` exposed. Keep the browser on one origin (no CORS).
- Country data is not served by the API; it stays static (ADR 0001).
- PostgreSQL 18, schema by Flyway (`src/main/resources/db/migration/V<n>__*.sql`; never
  edit an applied migration, add a new one), rows by Spring Data JDBC; no H2, no JPA.
  Read a query with `.list()`: its `.stream()` keeps the connection until closed (`ConnectionLeakCheck` fails the tests).
  `./mvnw spring-boot:run` starts the dev database (and Mailpit) from `compose.yaml`; every
  `@SpringBootTest` imports `TestcontainersConfiguration`. Both need Docker running.
- Accounts and auth (ADR 0011): session cookie plus CSRF token (`XSRF-TOKEN` cookie →
  `X-XSRF-TOKEN` header on every POST/PUT/DELETE). `security/SecurityConfig` denies
  every endpoint unless listed there as public; a new public endpoint goes in that list.
  Playing never needs an account.
- Sessions are in the database (ADR 0033, Spring Session JDBC, `V10`). A login ends after
  90 days without a visit; its cookie, sent only when a login starts, lasts 400 days (ADR
  0045). A login starts a new session and ends the old one (`auth/SessionLogin`), never `changeSessionId`; whatever
  is put in a session must stay serializable; one that can't be read counts as logged out
  (`SessionStoreConfig`); `AccountService.delete` deletes the account's rows too
  (`TokenCleanup` any left over);
  `DatabaseDownFilter` answers 503 when sessions can't be read or written.
- Hosted settings are in `application-prod.properties` (profile `prod`), from the
  environment without defaults; a new one goes in `deploy/compose.yaml`,
  `deploy/.env.example` and the server's `.env` (before the deploy).
- The session's principal is `account/AccountUser` (ADR 0016): read the player's rows by
  `@AuthenticationPrincipal AccountUser user` and `user.id()`, never by username (a
  deleted account's name can be registered again). `security/SessionAccountFilter` ends
  a session whose account is gone (and answers 503 if the database is down); a write
  that races the deletion throws `AccountGoneException` (401). So MockMvc
  tests log in with `@WithAccount` (saves a real account), not `@WithMockUser`.
- Account deletion (ADR 0016): `POST /api/account/delete` with the password (a wrong
  one is a 400 field error, counted in the failed-login bucket); rounds cascade.
- New names and passwords (ADR 0065): `account/UsernameRules` (names of the site and its people) and
  `account/PasswordRules` (the 10 000 most common, the username) refuse with a 400 on the field, only
  for new ones: never at a login. The browser doesn't check these.
- Email and password reset (ADR 0017): `users.email` holds only a confirmed address
  (unique ignoring case, ASCII, `account/EmailAddress`); one waiting for confirmation
  lives in `account_tokens` with its token (SHA-256 hash only, up to 3 live reset links
  and 1 confirmation link per account, single use, `AccountTokens`; expired rows deleted
  hourly). A new password bumps `users.password_version`; `AccountUser` carries the
  version it logged in with and `SessionAccountFilter` ends older sessions (unless the
  session now holds a newer login of it). Hash a new password before the transaction
  (`AccountService.encode`), and make links with the account locked. Change `users` rows
  with SQL updates of just the columns that change, never by saving a whole `User`. A
  transaction that changes an account and its tokens locks the `users` row first
  (`AccountTokens.lockAccount`), then the tokens; a link finds its account with `ownerOf`.
  Changes on `/account/*` ask for the password again (`requirePassword`, failed-login
  bucket). The public endpoints (`auth/PasswordResetController`) never tell whether an
  account or address exists: a reset request always answers 202, and its mail limit
  refuses silently. The reset request only looks the account up; the rest is
  `account/BackgroundWork` (ADR 0065; in tests it runs at once).
- Mail (ADR 0017): `mail/Mailer` (plain text, sent in the background by `SmtpMailer`,
  failures only logged, by exception class: no addresses in the log); texts in `account/AccountMails`; links start with
  `geoquiz.mail.site-url`, never the request's Host. Dev: Mailpit from `compose.yaml`,
  inbox at http://localhost:8025. Tests get `RecordingMailer` (from
  `TestcontainersConfiguration`; `RecordingMailer.token(mail)` reads a link's token);
  only `SmtpMailerTests` sends real SMTP, to a Mailpit container.
- Errors are problem details (`application/problem+json`, `web/ApiExceptionHandler`),
  with invalid fields under `errors`. Cookie and CSRF behaviour is tested over real HTTP
  (`auth/BrowserClient`), not MockMvc.
- The frontend reaches the API only through `frontend/src/data/`.
- Saved rounds (ADRs 0012, 0013, 0022): `round/`, `POST /api/rounds`, `GET /api/rounds/mine`
  and `GET /api/rounds/mine/bests`. A round has a `method` (`rounds.answer_method`) and
  `territories` (ADR 0027, required; rounds saved before V9 count as with territories;
  without them a round may not ask about a territory, `CountryData.isTerritory`);
  in a `type` round an answer may be null (no country) and carries `typed`, which no
  other round may. `mine` pages by round, not by offset: 20 per page,
  `?before=<roundId>` (the previous page's `next`), ordered by `(saved_at, id)`, so a round
  saved meanwhile never repeats one; `?mode=` gives one game's. `bests` gives one round
  per mode, method, regions and territories setting, with `played` and `perfect`: highest share right, then
  most questions, then time in tenths, then first saved. A round's time is
  `rounds.duration_ms` (ADR 0026; dates of rounds and Fill the map games: `round/GameDates`): the server sums each answer's `answeredAt - askedAt`
  when saving (checked: asked after the previous answer, answered after asked) and
  returns it as `durationMs`; bests and boards rank by it. The POST's answer adds `place`
  (`BoardPlaces`, implemented by `LeaderboardService`; null when the round is on no
  board; a hidden player gets the place they would have). The server scores a
  round itself (right = the answer is the asked country's id) and checks it against
  `countries.json`, which the Maven build copies from `frontend/public/data/`. A new
  game mode must also add its id and methods to `round/GameModes`, or its rounds can't be
  saved. `GET /api/account` adds `createdAt` and `roundsSaved`.
- Fill the map (ADR 0047): `fill/`, table `fill_results` (V11, the found ids in `found_ids`,
  cascades with the account). `POST /api/fill-results` (`FillRules` checks ids, region, order and
  times; savingRounds bucket; the same id again saves nothing new), `GET /api/fill-results/mine`
  and `/mine/bests` (fewest missed, then time), and 12 public boards (ADR 0054),
  `GET /api/leaderboards/fill-the-map?region=&hard=` (neither: whole world, normal; most found,
  then tenths, then first saved; at least `MIN_GAP` per country; only games whose `total` is the
  region's size today) with `/place?region=&hard=&found=&durationMs=` and `/mine?hard=` (the player's ranks).
- States and counties (ADR 0069): `area/`, table `area_results` (V13, both games). `POST /api/area-results/find` and `/fill`,
  `GET /api/area-results/mine` and `/mine/bests`, and one public leaderboard, `GET /api/leaderboards/states-and-counties?country=`
  with `/place`. `AreaData` reads the ids from `areas/*.json`, copied by Maven like `countries.json`. Counts for no globe.
- Progress (ADRs 0057, 0064): `progress/`, `GET /api/progress/mine`: worked out from the saved rounds
  when read, nothing stored. `Steps` is the rule (right: a step on, a miss changes nothing,
  so a country never goes back), `GlobeGame` which modes count on which map (a new mode belongs there too), `round/RoundProgress`
  the save's `globe` (what the round changed; null for a repeat over the limit). Both take from
  `RateLimits.progress()`, by account. `ProgressService` takes an account id.
- Daily voyage (ADR 0068): `voyage/`. `VoyagePacks` reads the voyage's folder (`docs/voyage.md`; never the real one in
  this public repository; `dev-voyage` is a made-up week without a `start`, which only `geoquiz.voyage.try-out` allows) and opens days by date in Oslo; `VoyagePack` is its format
  and checks. `GET /api/voyage`, `GET` and `POST /api/voyage/round`, `GET /api/voyage/pictures/{name}`: public, one address
  limit. Nothing about today's country before its round is done, nor about a day to come, ever (`VoyageApiTests`).
  `Streaks` (pure) works out days in a row and days off from `voyage_rounds` (V12). Answers are checked by `round/AnswerChecks`,
  shared with `RoundRules`, and count for the globe.
- Totals per day (ADR 0070): `stats/DailyCounts`, table `daily_counts` (V14): visits (`GET /api/session?visit=true`, asked once when the
  site opens) and games finished logged out (the `/place` endpoints; `POST /api/voyage/round` unless `?again=true`), counted in memory,
  saved every minute. Only numbers, never anything about who: the privacy page promises it. Saved games and accounts are counted from their own tables.
- Players' pages (ADR 0060): `player/`, `GET /api/players/{username}` (public, its own address limit). `PlayerService.PlayerPage`
  is all that anyone may know of a player; `PlayerApiTests` lists its fields, and the privacy page says them.
  A hidden player gets the same 404 as an unknown one. Places come from `LeaderboardService.placesOf` and `FillService.placesOf`.
- Leaderboards (ADRs 0014, 0022, 0046, 0063): `leaderboard/`,
  `GET /api/leaderboards/{modeId}?method=&region=` (public; `method` required). A board is
  a mode and method on the whole world or one region, of rounds without territories (54
  boards); each player's best round
  of `LeaderboardService.QUESTIONS` (10, tested against the frontend's
  `DEFAULT_QUESTION_COUNT`) taking at least 0.5 s per question: score, then time in
  tenths of a second (as shown; ties share a rank), then first saved; top 20 plus the
  logged-in player's own entry (`you`). Only regions with at least 10 places asked
  (`CountryData.countIn(region, false)`). `GET /api/leaderboards` (the first page): each
  world board somebody is on, its `players`, `top` three and `you` (further down), in one query. Worked
  out when read,
  not stored. `GET /api/leaderboards/{modeId}/place?...&score=&durationMs=` (ADR 0040, public,
  same rate limit) gives the `rank` a round would have, null if too fast; it takes the
  browser's word, as nothing is stored. `GET /api/leaderboards/{modeId}/mine?method=` (logged in) gives the
  player's rank on each board of a game they are on. Hide a player by hand:
  `deploy/names.sh hide NAME` on the server. Words no new username may have are in
  `account/UsernameWords` (ADR 0066: clear cases only, never a place or a common name).
- Rate limits (ADR 0015): `ratelimit/`, token buckets in memory (Bucket4j in Caffeine).
  Every API request but the health checks and the voyage's pictures (`voyagePictures`) takes from one roomy `AddressLimit`
  (`security/RequestLimitFilter`, ADR 0053), before any database work; the rest are for single
  endpoints. `RateLimits` has `AddressLimit`s (login and registration attempts, accounts created,
  leaderboards, players' pages), keyed by `ClientAddress.of(request)`: the connection's address, IPv6 by
  /64 plus a 16× looser bucket per /48; never read `X-Forwarded-For` yourself. And
  `RateLimit`s by lower-cased username (failed logins, saving rounds, reading one's globe, reset mail,
  confirmation mail, password changes and checks), by client host plus username (reset
  mail per requester) or by address (confirmation mail per recipient); reset requests
  have their own `AddressLimit`. Reset and confirmation mail never share a bucket; the
  reset and recipient limits refuse silently, the others visibly. Controllers call
  `take(...)` before the work and `giveBack(...)` when the request doesn't count (e.g. a
  successful login, a server error). `TooManyRequestsException` → 429 problem detail
  with `Retry-After`. Numbers in `geoquiz.rate-limits.*`;
  `src/test/resources/config/application.properties` raises them for all tests (every
  test request comes from the same address), and `RateLimitApiTests` sets small ones and calls
  `RateLimits.reset()` before each test. A new public or costly endpoint needs a limit of its own.
  In dev the real limits apply (everything comes from 127.0.0.1 or ::1 through Vite, e.g.
  5 new accounts an hour); restarting the backend resets them.
- Invalid fields the server checks itself throw `web/InvalidFieldsException` (400 with
  `errors`, like Bean Validation); `round/InvalidRoundException` extends it.

## CI

`.github/workflows/ci.yml` has two jobs to check a change, and `deploy` (below). `frontend (lint, typecheck, test)`:
`npm ci` → lint → format check → typecheck → `vitest run` → build.
`backend (build, test)`: `./mvnw -B verify`. `main` is protected by a ruleset that
requires both checks. Renaming a job
breaks its required check. Don't add path filters: a skipped required check stays
pending.

## Hosting (ADR 0033)

One server, Docker Compose, files in `deploy/`; the guide (setup, everyday, restore) is
`docs/hosting.md`. `deploy` in `ci.yml` runs after both checks on `main`, when the
repository variable `DEPLOY_ENABLED` is `true`: builds both images, runs `deploy.sh` on the
server, which goes back to the last version that worked if the new one doesn't.

- A migration must leave the version before it working (add first, remove in a later
  release), or going back breaks the site.
- Caddy (`deploy/web/Caddyfile`) sets the security headers and the CSP: this site only, no
  inline `<style>`, `style=""` in HTML, or script but the theme's, whose hash `csp.mjs`
  works out (React's `style` prop is fine). Dev has no CSP, so check a new kind of resource
  in the web image. The site's files are compressed when the image is built (`compress.mjs`), never
  per visitor: that took more memory than the server has with a few hundred players at once.
- The repository and its job logs are public: a deploy prints no log lines of the server.
- Caddy must stay on the host's network and the backend on `127.0.0.1` only: the rate
  limits trust the address Caddy passes on (ADR 0015, `HostedSiteTests`).
- Watching (ADR 0035): Better Stack checks `/` and `/api/health` and has three heartbeats,
  called by `backup.sh` (`BACKUP_HEARTBEAT_URL` in `.env`, `/fail` on an error) and by the
  `deploy` job (secret `DEPLOY_HEARTBEAT_URL`), and by `voyage/VoyageWatch` (`VOYAGE_HEARTBEAT_URL`). All optional and never printed. CI also runs
  monthly on a schedule, which redeploys `main` with fresh images.
- The voyage's days (ADR 0068): `voyage.sh` fetches them every ten minutes from their private repository into
  `/opt/paper-globe/voyage`, mounted read-only as `/voyage`.
- Scripts in `deploy/` are checked with ShellCheck, the workflow with actionlint (both run
  from their Docker images).

## Gotchas

- `@emnapi/core` and `@emnapi/runtime` are pinned as devDependencies on purpose. npm on
  Windows drops them from the lockfile, which breaks `npm ci` on Linux CI. Do not remove
  them. After `npm install` changes the lockfile, check they are still in it.
- TypeScript is pinned to `~6.0`, because typescript-eslint does not support TS 7 yet.
- `.gitattributes` forces LF line endings. The developer's Git has `core.autocrlf=true`,
  and files with CRLF fail `format:check` locally even though CI passes. If Prettier
  flags a whole file you didn't edit, check its line endings first.
- Prettier only checks `frontend/`. Root Markdown files (like this one) can be formatted
  with `npx prettier --config .prettierrc.json --write ../<file>` from `frontend/`. The
  `--config` flag is required: Prettier looks for config from the file's own directory,
  so without it root and `data/` files get Prettier's defaults.
- Don't write files with PowerShell `Set-Content` or `-replace` round trips: they mangle
  UTF-8 (… ✓ ²) and add a BOM. Use the Edit/Write tools, or Python/Node with UTF-8.
- Windows file names ignore case: `island.ts` next to `Island.tsx` is one file to the
  file system, and broke the typecheck. Give a module and a component different names
  (e.g. `islandShape.ts`). After renaming such a file, restart Vite: its module graph
  keeps the old name.
- Stopping a background `npx vite` or `./mvnw spring-boot:run` task leaves the node or
  java process running (and, for the backend, the dev database container). Kill it by
  port (5173, 8080), after checking the process's command line; then
  `docker compose stop` in `backend/` (keeps the data).
- jsdom can't test gestures, real focus or accessibility behaviour. For those, drive
  headless Chrome (`C:/Program Files/Google/Chrome/Application/chrome.exe` with
  `--headless=new --remote-debugging-port=...`) over the DevTools protocol with Node
  24's built-in WebSocket: clicks, wheel, keys, screenshots,
  `Accessibility.getFullAXTree`. Keep such scripts in the scratchpad, not the repo.
- When a test guards a fix, temporarily undo the fix and check that the test fails.
- Fake timers in Vitest: Testing Library moves them itself (in `findBy*`, `waitFor` and
  after each userEvent) only if a `jest` global exists. Stub one
  (`vi.stubGlobal('jest', { advanceTimersByTime: ... })`, as in `GameScreen.test.tsx`)
  rather than `shouldAdvanceTime`, which lets real time move the clock (issue #13). Give
  userEvent `advanceTimers: vi.advanceTimersByTime`, and don't use the bare `userEvent`.
- RTL's `findBy*`/`waitFor` can resolve before React has run effect cleanups (e.g. a
  removed event listener). Before asserting on what an effect set up or tore down,
  flush with `await act(async () => {})`, or the test is flaky under load.
- `backend/mvnw` must be committed as executable, or CI fails with "Permission denied".
  Git on Windows doesn't record it: `git add --chmod=+x backend/mvnw`.

## Workflow

Every feature follows: **issue → branch → plan → build → PR → /code-review → CI green →
merge.** Conventional commits (`feat:`, `fix:`, `chore:`, `ci:`, `docs:`, `test:`).
Never commit directly to `main`.

From the first deploy on, work goes to `dev`: feature branches start there and their PRs
target it; a PR from `dev` to `main` is a release and deploys. GitHub ignores
`Closes #N` in a PR to `dev`: list it for every finished issue in the release PR to `main`.

**The user does all git and GitHub actions** (issues, branches, commits, push, pull, PRs,
merges). Do not run them unless asked. Read-only commands (`git status`, `git diff`,
`git log`) are fine. Instead:

- write GitHub issue text (title + body) in a copyable block
- give the exact command for the branch to create
- say when to commit or push (after a coherent step that passes the checks), with exact
  commands and a conventional commit message
- when a PR is due, write the title and description in a copyable markdown block
  following `.github/pull_request_template.md`, ending with `Closes #N`
  (a PR to `dev`: `For #N`)

After each merged PR (or earlier if the conversation gets long), recommend starting a
new conversation, get everything ready for the switch, and give a paste-ready handoff
message.

## Code review format

When reporting review findings (from `/code-review` or otherwise), group them by
severity, most severe first, with the marker at the start of each finding:

- 🔴 **Critical:** must fix before merge (bugs, broken behavior, wrong docs, security)
- 🟠 **Recommended:** should fix, but not blocking (robustness, maintainability)
- 🔵 **Suggestion:** optional, nice to have (small cleanups, polish)

Each finding: file and line, one-line problem, why it matters, suggested fix. If you
disagree with a finding, say so and why instead of listing it as-is.
