# 0030. The favicon: a small atlas globe

- **Status:** Accepted. Adds to [ADR 0018](0018-design-system-atlas-page.md) (the atlas
  look).
- **Date:** 2026-12-11

## Context

The tab icon was still Vite's (`frontend/public/favicon.svg`). It has to read at 16 px (a
tab at 100% scaling) and 32 px (high-DPI screens), in light and dark browser tabs, and
belong to the atlas page of ADR 0018.

Five options were drawn and shown at real size in mock day and night tab strips: the
header's `GlobeMark` made bolder (its graticule turns to mush at 16 px), a globe with each
region in its own tint, a plain globe of real land, a paper square in the survey-red
ticked frame of the start button (puts red, which means "wrong" and "start", in every
tab), and a globe with the game's red answer pin (the pin takes over at 16 px).

## Decision

- **The plain globe.** An orthographic globe seen from 25° N, 15° E (Europe and Africa),
  Natural Earth land from `world.topo.json` in the ochre tint with a coast line, a faint
  graticule of three meridians and three parallels, blue-grey water and an ink rim, in a 32-unit view box.
- **Worked out once and committed,** like `GlobeMark`'s graticule: the land was projected
  with d3-geo, islands under 0.6 square pixels dropped, the coast simplified to
  about a third of a pixel and snapped to half pixels (1.6 KB). It is not generated at
  build time; redraw it by hand the same way if the look changes.
- **Night follows the browser, not the theme setting.** The SVG carries the night tokens
  under `@media (prefers-color-scheme: dark)` (a lighter ochre, `#9c874a`, so the land
  still shows at 16 px). A favicon is a separate document and can't see the page's
  `data-theme`, so a player who picks night in the app while the browser is light gets
  the day icon; on a light tab strip that is the right one.
- **A 32 px PNG** (`favicon-32.png`, day colours, transparent corners) is linked before
  the SVG for browsers without SVG icons; browsers that take SVG pick it over the PNG.
  It is the SVG rendered at 32 px; render it again whenever the SVG changes.
- The phone home-screen icon, `theme-color` and the image for shared links are left to
  the page titles and meta tags work, which can reuse this drawing.

## Consequences

- One drawing, two files to keep in step (`favicon.svg`, `favicon-32.png`).
- No ICO: every browser the app supports takes a PNG or SVG icon.
