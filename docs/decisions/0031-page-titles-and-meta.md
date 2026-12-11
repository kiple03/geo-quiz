# 0031. Page titles, description, theme-color, home-screen icon and share image

- **Status:** Accepted. Adds to [ADR 0018](0018-design-system-atlas-page.md) (the atlas
  look) and [ADR 0030](0030-favicon.md) (the favicon).
- **Date:** 2026-12-11

## Context

Every page was titled "Geo Quiz", and `index.html` had no description, `theme-color`,
home-screen icon, manifest or image for shared links. All are needed before hosting.

Options were shown in a preview page: three title patterns (heading then " — Geo Quiz";
the same with dots throughout; region first), three descriptions, four home-screen icons
(the favicon scaled up, the globe redrawn for 180 px, that on contour paper, a smaller
globe in the home card's frame) and four share images (a globe plate, the home title
card, a world map in the region tints, the globe plate at night).

The app is a single-page app with no server rendering: link previews and search
engines read `index.html` as served, before any script runs.

## Decision

- **Titles: the page's heading, then " — Geo Quiz"**, most specific first, so a narrow
  tab still shows the page: `Find the country · Europe — Geo Quiz`. Parts within the
  heading keep the game page's dots; the dash sets the site's name apart.
  - Game pages (`/games`, `/play`, `/leaderboard`) name the round like the game page's
    heading, `game/roundTitle.ts` `roundTitleParts`: the question (not the tile's name),
    the regions (none for the whole world) and "typing" when that isn't the game's own
    method. The territories setting is left out, as in the heading, except on a
    leaderboard, where each setting is its own board: "Leaderboard · Name the capital ·
    Europe · with territories". Several regions are on no board, so a leaderboard's
    title leaves them out.
  - Results put the score first: `7 of 10 · Find the country · Europe — Geo Quiz`. A
    round's title doesn't change from question to question.
  - The home page is the one with the name first ("Geo Quiz — An atlas of the world's
    countries, capitals and flags"): it is what search results and bookmarks show. It is
    also `index.html`'s title, so the first paint and link previews have it.
  - Others: "Leaderboard · …", "My scores", "Find the country · My scores", "All rounds
    · My scores" (with the game's name for `?mode=`), "Settings", "Account", "Log in",
    "Register", the password and email pages' headings, "Off the map", and the error
    page's "Something went wrong".
- **`ui/PageTitle`** sets `document.title` while it is on screen, one beside each
  screen's heading (`ui/titles.ts` `pageTitle(...parts)` writes the title). The last set
  wins; one marked `over` (the results) wins over the page's own even when that is set
  again; with none left, the home title shows. React 19's hoisted `<title>` wasn't used:
  two at once (the game page and its results) leave the browser to choose.
- **One description for the whole site**, in `index.html` and the manifest: "An atlas of
  the world's countries, capitals and flags. Find countries on the map, name their
  capitals and flags, region by region. No account needed." (149 characters, so search
  results don't cut it.) Pages have no descriptions of their own: nothing reading them
  would run the script that sets one.
- **`theme-color` is the paper and follows the theme setting.** Two tags, for a light
  and a dark device, get `#ebe1c8` or `#2b271e` (`--color-paper`) for the setting: both
  day for Day, both night for Night, one each for Device. The inline script in
  `index.html` sets them before the first paint, `settings/theme.ts` (`THEME_COLORS`)
  when the setting changes. Unlike the favicon, the tags are part of the page, so they
  can follow it.
- **Home-screen icon: the ADR 0030 globe redrawn for 180 px**, on the paper (iOS keeps
  no transparency and rounds the corners itself). Same view, colours and hand-drawn
  graticule; at 180 px the globe's radius is 66, coast and graticule 1.6 wide, the rim
  6; land simplified with Ramer-Douglas-Peucker at 0.45 px (split at the farthest point),
  rings under 2 px² dropped, not snapped to half units. Other sizes scale every number
  with the size: `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png`, and
  `icon-maskable-512.png` with the radius at 56 per 180, inside Android's safe circle.
- **A small manifest** (`site.webmanifest`): name, description, `start_url` `/`,
  `display: browser` (from the home screen it is the same site in the browser, so the
  back button and mail links work as now), the paper as `background_color` and
  `theme_color`, the icons. No service worker or offline play.
- **Share image: the globe plate** (`og-image.png`, 1200 × 630, day colours): a large
  globe on contour paper in a frame of degree bars, beside the home page's line, "GEO
  QUIZ" in the lettering, "197 countries · 5 regions · 5 games" and the scale bar. The
  `og:` and `twitter:card` tags give it with the home title and the description.
  `og:image` needs an absolute URL: it gets the site's address at hosting. Drawn as
  follows (px, day tokens of `index.css`), so it can be drawn again:
  - Paper `--color-paper` over the whole image.
  - Contour paper: a field on a grid of points every 8 px (x, y its column and row,
    from 0), the sum over i = 0…8 of
    `amp · sin(1.6·kx·x + 1.6·ky·y + p) · cos(ky·x − kx·y + a)`, with
    `amp = 1 / (1 + 0.5i)`, `kx` and `ky = (r − 0.5) · 0.09 / (1 + 0.4i)`, `a` and
    `p = r · 6.28`. Each r comes from the generator s ← (1664525 · s + 1013904223) mod
    2³², r = s / 2³², starting from s = 21, taken in the order a, kx, ky, p for each i.
    Lines by d3-contour (`smooth`) at levels −2.4 to 2.4 every 0.22, scaled up by 8, in
    `--color-line` at 45% opacity, 1 px wide, every fifth level 1.8 px.
  - Degree bars round the box (24, 24, 1152 × 582): a 12 px band between two rules 1.5
    px wide, each side split into bars of about 44 px (the count rounded), every other
    one filled in `--color-frame`, each side starting at the end a clockwise walk round
    the frame reaches first (the top from the left, the right side from the top, and so
    on); the corners are outlined squares.
  - The globe: a paper disc of radius 236 under it, then the ADR 0030 view (water,
    ochre land, coast, ink rim) at (345, 315) with radius 226; a projected graticule
    every 30° in ink at 30% opacity, 1.4 wide; coast 1.6, rim 7; land simplified at
    0.35 px, rings under 2 px² dropped.
  - Text in a column from (640, 150), 470 wide: the line "An atlas of the world's
    countries, capitals and flags" in `.note` italic, 26 px, `--color-muted`, 22 below
    it "Geo" and "Quiz" on two lines in the lettering (Roboto Serif, 135% width, 700,
    uppercase) at 96 px, line height 0.95, letter spacing 0.04em; 30 below, "197
    countries · 5 regions · 5 games" in the lettering at 15 px, spacing 0.12em, ink.
  - The scale bar at (640, 505): six segments in a 220 × 12 box with a 1.5 px
    `--color-frame` border, the first, third and fifth filled, then 14 px on "Scale 1 :
    50 000 000" in `.note` at 20 px, `--color-muted`.
- **The images are worked out once and committed**, like the favicon: drawn with d3-geo
  from `world.topo.json` as SVG in an HTML page with the app's fonts
  (`@fontsource-variable`), rendered by headless Chrome (`--screenshot`, device scale 1,
  `--virtual-time-budget=3000` so the fonts load) and saved as optimised RGB PNGs.
  Redraw them with the settings above.
- `app/indexHtml.test.ts` keeps `index.html` in step with the app: the home title, the
  description (also the manifest's) and the inline `theme-color` script.

## Consequences

- Every new screen needs a `PageTitle`; a game page's title follows its heading through
  `roundTitleParts`.
- Every shared link shows the same card, whatever the page.
- Five more committed images to redraw if the globe changes.
- Before hosting: make `og:image` absolute.
