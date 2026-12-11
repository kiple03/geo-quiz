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
    method. The territories setting is left out, as in the heading.
  - Results put the score first: `7 of 10 · Find the country · Europe — Geo Quiz`. A
    round's title doesn't change from question to question.
  - The home page is the one with the name first, `Geo Quiz — An atlas of the world's
countries, capitals and flags`: it is what search results and bookmarks show. It is
    also `index.html`'s title, so the first paint and link previews have it.
  - Others: `Leaderboard · …`, `My scores`, `Find the country · My scores`, `All rounds
· My scores` (with the game's name for `?mode=`), `Settings`, `Account`, `Log in`,
    `Register`, the password and email pages' headings, `Off the map`, and the error
    page's `Something went wrong`.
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
- **Share image: the globe plate** (`og-image.png`, 1200 × 630, day colours). The globe
  (radius 226 at 345, 315, a 30° projected graticule, rim 7) on contour paper, in a
  frame of degree bars, beside the home page's line, "GEO QUIZ" in the lettering, "197
  countries · 5 regions · 5 games" and the scale bar. The `og:` and `twitter:card`
  tags give it with the home title and the description. `og:image` needs an absolute
  URL: it gets the site's address at hosting.
- **The images are worked out once and committed**, like the favicon: drawn with d3-geo
  from `world.topo.json` and rendered to PNG by headless Chrome with the app's fonts.
  Redraw them with the settings above.
- `app/indexHtml.test.ts` keeps `index.html` in step with the app: the home title, the
  description (also the manifest's) and the inline `theme-color` script.

## Consequences

- Every new screen needs a `PageTitle`; a game page's title follows its heading through
  `roundTitleParts`.
- Every shared link shows the same card, whatever the page.
- Five more committed images to redraw if the globe changes.
- Before hosting: make `og:image` absolute.
