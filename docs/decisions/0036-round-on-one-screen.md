# 0036. A round fits on one screen, and pages don't jump

- **Status:** Accepted. Changes the layout of the quiz pages in
  [ADR 0018](0018-design-system-atlas-page.md) and the phone map of
  [ADR 0004](0004-map-zoom-and-markers.md).
- **Date:** 2026-12-16

## Context

A map round was taller than the screen on phones and on a 1280×800 laptop. Answering moves
focus to "Next question" ([ADR 0005](0005-map-keyboard-and-screen-reader-play.md)), which was
below the screen, so the browser scrolled to it, and the next question scrolled back up: on a
375×812 phone 331 px down and 161 px up, every question (issues #95 and #96). On phones the
tall map frame showed mostly sea and neighbouring continents, and the inset map of capital and
flag rounds, the reveal, was below the screen.

## Decision

- **While a question is on screen, the page under the header is as tall as the rest of the
  screen**, and the map takes the height the other parts leave. The unit is `svh`, the screen
  with a phone's browser bars showing. These are minimum heights: with very large text, or on
  a very small screen, the page grows and scrolls rather than cut something off. The footer
  comes below.
- **Map round, wide screens: the question is beside the map**, in a column with the progress,
  the feedback and, at its foot, Next. The user's choice after seeing both as previews: a map
  needs its height more than its width, as the width was mostly ocean. The page is a little
  wider than others on a large screen.
- **Map round, upright phones and tablets:** question, map, feedback, Next, one under the
  other, the map about as high as it is wide. ADR 0018's prompt across the card stays there.
- **Capital and flag rounds** keep the question on the left and the inset on the right. On
  upright phones the inset goes between the prompt and the answers, and options are two by two
  instead of one column; "Name the flag" has the flag and the inset side by side.
- **Everything has a reserved place**, so nothing moves while answering.
- **The map fills a frame of any shape.** The SVG still keeps its aspect ratio, but the zoom
  (`useMapZoom`, `visibleExtent`) works with all that is visible, not only the `viewBox`: a
  region is fitted to the frame's real shape, and panning reaches its edges. If the frame
  changes shape, a map on its home view is fitted again. The player's own zoom is kept between
  questions, as before ([ADR 0006](0006-region-quizzes.md)).
- **Focus moves as before, without scrolling** (`ui/focusInPlace`): the page only moves for an
  element that is off screen. The results open at the top, with "Play again" focused.
- **Our own scroll handling** (`app/pageScroll.ts`): a link opens its page at the top; back,
  forward and a reload put the page where it was; a setting in the URL (it replaces the
  history entry, within the same part of the site) leaves the page alone. A round always
  opens at the top: its history entry may hold the position of finished results.

## Consequences

- A new mode with a map joins these layouts through `MapClickPlay.css`'s grid; a mode with an
  inset through `.round--inset`. Both need checking at 375×640 and 1280×650, which is what
  browser bars leave of a 375×812 phone and a 1280×800 laptop.
- In a tall window the whole world is drawn smaller than it was on the full width, with sea
  above and below it. Regions are as large as before or larger.
- Navigation code must use `replace` for settings and a normal link for pages, or the page
  scrolls when it shouldn't.
- A capital or flag round on a phone held sideways still needs a little scrolling for the last
  line; its question, reveal and Next are in view.

Not chosen:

- **React Router's `ScrollRestoration`.** It needs a data router, and would mean moving all
  routes for one feature.
- **Next over the map.** It would hide the country being shown.
