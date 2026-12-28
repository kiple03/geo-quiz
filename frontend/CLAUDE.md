# Frontend

Modular (ADR 0003): new features should be additive. More guides are in `src/game/`, `src/game/fill/`,
`src/game/areas/`, `src/game/letters/`, `src/game/cities/`, `src/map/`, `src/screens/home/`, `src/screens/leaderboard/`, `src/screens/progress/`
and `src/screens/voyage/`.

| Folder in `src/` | What is there                                                                  |
| ---------------- | ------------------------------------------------------------------------------ |
| `app/`           | All routes (`App.tsx`), the shared layout (`AppShell`, `AppHeader`), ways back |
| `screens/`       | Pages that aren't a game; `motifs/` has the drawings on the small pages        |
| `game/`          | The games                                                                      |
| `map/`           | The flat maps                                                                  |
| `data/`          | The only place that knows where data is loaded from, static files and the API  |
| `auth/`          | The session (`AuthProvider`, `useAuth()`), the account menu, the login forms   |
| `settings/`      | Theme, animation, speedrun, intro: kept in `localStorage`                      |
| `ui/`            | Shared components. Look here before making one                                 |
| `flags/`         | `CountryFlag`, `FlagImage`                                                     |

## Look (ADR 0018)

- Use the tokens in `index.css` for every colour (`--color-line` is for decoration only), and its classes
  for type: `.lettering`, `.note`, `.figure`. h1 and h2 are lettered already.
- Theme (ADR 0020): `data-theme` on `<html>`, day by default. Never read `prefers-color-scheme` alone:
  night-only CSS goes under `[data-theme='night']` and under `[data-theme='device']` in
  `@media (prefers-color-scheme: dark)`. An inline script in `index.html` sets it before the first paint (same
  key and values as `settings/theme.ts`). A part that is always in the day's colours takes the class
  `day-colours`: `color-scheme` alone doesn't work in the built CSS.
- Animation: every new one must follow the setting. CSS gets `data-motion="on|off"` on `<html>`, where off
  zeroes transitions and animations, so keep end states with `animation-fill-mode`; other code asks
  `motionEnabled()`, components `useMotion()`.
- Nothing may jump. Put anything that appears or grows in a `ui/Glide`, or reserve its height (ADR 0040).
- `.button--map` is only for starting a round and "Play again", `.button--primary` for forms,
  `.button--danger` for removing and deleting.
- The hatch tokens (`--hatch-ok`, `--hatch-wrong`) are declared on every element, so they take locally set
  colours. SVG patterns (`app/HatchPatterns.tsx`) are in user units and would thicken on a zoomed map.
- Backgrounds: contour paper (`ui/ContourPaper`) on most pages, old paper on Discoveries, My scores and
  players' pages, a sea chart on the leaderboards, nothing but a faint corner globe on game pages: they stay calm.
  A collection's start page (A to Z) has contour paper, as the home page.
- Drawings are `aria-hidden`, so the text beside them must say all they show.
- Roboto Serif is loaded without its optical-size axis on purpose (ADR 0019).
- The fonts in `src/fonts/` have only weights 400 to 900 and normal or wider widths, the italic normal width only
  (ADR 0073). For more, change `trim.py` and `fonts.css` together.
- `public/favicon.svg` and `favicon-32.png` change together. The home-screen icons and `og-image.png` are the
  same globe: redraw them with the settings in ADRs 0030 and 0031.
- Lazy chunks load with `ui/lazy.ts` `loadOnce`; Rough.js and d3-contour only through `ui/loadRough.ts` and
  `ui/loadContours.ts`.

## Pages

- A new page needs a route, a `ui/PageTitle` beside its heading (`pageTitle(...)`, ADR 0031), a `BackLine` and
  its label in `PAGES` (`app/wayBack.ts`). Game pages take their title from `game/roundTitle.ts`.
- `app/indexHtml.test.ts` keeps `index.html`, the web manifest and `THEME_COLORS` in step.
- Header (ADR 0061): always one line, every button an icon and its word. Pressed again on its page, a button
  leads back to where the player was (ADR 0058, rules in `app/wayBack.ts`). Links that need the API are hidden when it
  can't be reached. No link may move between pages.
- Ways back (ADR 0052): `app/cameFrom.ts` follows where the player came from, so links carry nothing. Links home take
  their region from `useAtlasSearch`. `WaitingStrip` shows the unfinished round or map: read them through
  `useWaitingRound` and `useWaitingFill`, which leave out one the data no longer fits.
- Scrolling (ADR 0036): `app/pageScroll.ts` puts the page back on back, forward and reload, and leaves it alone
  for a setting in the URL, so settings must navigate with `replace: true`.
- Focus: move it with `ui/focusInPlace`, never `autoFocus`, for anything far down a page.
- `AppShell`'s error boundary clears on navigation but doesn't remount the screen: a remount on
  `setSearchParams` would drop the focus from a chip just picked.
- My scores (`screens/scores/`) splits a game's bests by the territories setting, and opens on the one the
  player has played: rounds saved before ADR 0027 all count as with territories.
- Statistics (ADR 0071): `/statistics` is for the admin only (`SessionUser.admin`), else `NotFound`. Its
  games are those of `game/games.ts`, and the voyage. Tests: `renderApp(path, { auth, statistics })`.

## Data and the API

- Datasets load separately, on first use, and stay cached (ADR 0007).
- API calls go through `data/api.ts` `apiFetch` (ADR 0011). `ApiError.reachedApi` is false when something other
  than the API answered, e.g. the dev proxy with the backend down.
- Each part of the API has an interface and a context in `data/` (`RoundsApi` and `useRoundsApi()`, and so on). Tests
  pass their own: `renderApp(path, { rounds, auth, account, progress, players, fill, areaResults, letterResults, voyage,
leaderboards, loaders })`, each with a harmless default.
- `useAuth().state` is `loading`, `unavailable`, `anonymous` or `user`. On a 401 from a call that needs a login, call
  `sessionExpired()`.
- Flags (ADR 0008): the rules are in `data/flags.ts`. A flag may go next to a country's name, never where it
  would give the answer away (e.g. on capital options).

## Account

- `auth/rules.ts` mirrors the server's account rules; those for names and passwords in use (ADR 0065) are the
  server's alone.
- Links to `/login` and `/register` carry `authLinkState(location)`, so that the form returns the player there.
- A mail link carries its token in the fragment; `screens/linkToken.ts` reads it once and takes it out of the
  address bar. A reset doesn't log in.
- Forgot password says the same whatever the server found.
- `AccountNav` is a disclosure button, not an ARIA menu. A click outside it that lands in `main` only closes it, so
  it never answers a question. Escape is listened for on `document`, as Safari doesn't focus a clicked button.
- On the account page a form waiting for the server stays open, so its answer is never lost.
- The player's island (`ui/islandShape.ts`) is made from the lower-cased, trimmed name: a change there changes
  everyone's island.

## Tests

- Vitest runs in jsdom with globals enabled; `src/setupTests.ts` loads the jest-dom matchers and clears
  `sessionStorage`. Open the account menu with `test/accountMenu.ts`.
- jsdom can't test gestures, real focus or accessibility behaviour. For those, drive
  headless Chrome (`C:/Program Files/Google/Chrome/Application/chrome.exe` with
  `--headless=new --remote-debugging-port=...`) over the DevTools protocol with Node
  24's built-in WebSocket: clicks, wheel, keys, screenshots,
  `Accessibility.getFullAXTree`. Keep such scripts in the scratchpad, not the repo.
- Fake timers: call `fakeClock()` (`test/clock.ts`) at the top of the file or `describe`, never
  `shouldAdvanceTime` (issue #13). It lets Testing Library move the clock and stops waits left by a
  test that ran out of time. Use `userEvent.setup({ advanceTimers: vi.advanceTimersByTime })`, not
  the bare `userEvent`. What the code loads with `import()` must be imported in the test file too. A
  test must never wait in real time for an animation.
- A request the test answers itself: `heldCall()` (`test/heldCall.ts`), which answers only once the
  page has asked. The tests run in Vitest's `vmThreads`, where a few browser functions
  (`performance.getEntriesByType`) are missing from `window`: stub them, don't spy on them.
- RTL's `findBy*`/`waitFor` can resolve before React has run effect cleanups (e.g. a
  removed event listener). Before asserting on what an effect set up or tore down,
  flush with `await act(async () => {})`, or the test is flaky under load.

## Packages

- `@emnapi/core` and `@emnapi/runtime` are pinned as devDependencies on purpose. npm on
  Windows drops them from the lockfile, which breaks `npm ci` on Linux CI. Do not remove
  them. After `npm install` changes the lockfile, check they are still in it.
- TypeScript is pinned to `~6.0`, because typescript-eslint does not support TS 7 yet.
