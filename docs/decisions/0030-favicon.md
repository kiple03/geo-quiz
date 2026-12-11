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
  graticule of three meridians and three parallels, blue-grey water and an ink rim, in a
  32-unit view box.
- **Worked out once and committed,** like `GlobeMark`'s graticule (1.6 KB). It is not
  generated at build time; to redraw it (or draw it larger, e.g. for a home-screen icon),
  use the same settings:
  - Land: all of `world.topo.json` merged, `geoOrthographic().rotate([-15, -25])`,
    centred at (16, 16), `scale(14.5)`, `clipAngle(90)`, `precision(0.5)`. Polygons whose
    projected area is under 0.6 square units dropped; each ring simplified with
    Ramer-Douglas-Peucker at 0.35 units (split at its farthest point so both halves keep
    their shape), then snapped to half units and written as relative path commands.
  - Graticule: drawn by hand, not projected: the equator and central meridian as straight
    lines, two parallels at y 9.5 and 22.5 and two meridians as curves.
  - Strokes: coast 0.7 in `coast`, graticule 0.7 in `ink` at 35% opacity, rim radius 14.5
    and 2.2 wide in `ink`, land clipped to the disc.
  - Scale the numbers with the view box for a larger icon, and keep the same centre.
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
