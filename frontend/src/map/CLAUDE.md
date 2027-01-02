# The flat maps

`WorldMap` (the map game), `FillMap`, `InsetMap` and `RoundMap` share what is here. jsdom sees little of it: check a
change in a browser, dragging and zooming, at a phone's size too.

## Speed

- What is done on every frame of a drag must stay cheap. `updateOverlays` returns early unless the zoom changed.
- Never draw on the page's own thread (the paper is a worker's work), and make paths only while the map is still, or a
  drag loses frames.
- Dots, crowds, marks and anything else that follows the zoom are placed on the elements, outside React. React owns the
  SVG's class, so states set by hand are data attributes (`data-panning`).

## Round the world (ADR 0043)

- Miller's projection, cut in the Bering Strait (`worldEdge.ts`), repeating every `MAP_WIDTH` units. Longitudes go
  up to 191.4, and a `GeoBox` across 180° has an east over 180. Only Antarctica is cut (`MapShape.coast`).
- Never compare two map `x` directly: use `wrap.ts` (`nearestX`, `shortWay`, `unionBounds`).
- The zoomed layer holds two copies (`data-copy`), so a test or script that looks for a shape finds it twice.

## Zoom

- `useMapZoom` fits views to all of the frame, and the map fills its container.
- The first question starts on the region's view, and the next ones zoom out from where the last ended to at most 1.5
  times it (`nextQuestionView`, ADR 0062): a view must never depend on what is asked.
- On a phone a round about the whole world starts on `PHONE_START` (`phoneWorld.ts`, ADR 0087), a part of it: the next
  question stays where the player dragged the map to (`roams`), never where the asked place is. Fill the map has
  `PHONE_WORLD` (ADR 0081), with all 197 countries in it.
- What lies over the map has `data-over-map="top"` or `"bottom"` (`covered.ts`), and every view keeps clear of it. It must
  be on the page when the map mounts, also while it is empty.
- What `reveal` brought into view stays there, as close as it was, when the frame changes shape (a phone's keyboard).
- Marks outside the zoomed layer are in screen px; hatch patterns inside it are scaled by the zoom.

## Small countries (ADR 0037)

- `smallCountries.ts` (pure) decides who is small, lays out the dots, and says what a click means: a country, or a
  closer look where it could be several, never a guess.
- There is one click handler, on the SVG; dots and crowds take no pointer events.
- `PointedPicture` shows a country that runs off the screen, never its name.

## Detail (ADR 0042)

- `detail.ts` is pure, `useMapDetail` fetches while zooming and swaps everything in view at once when a gesture ends.
- Detail paths keep `data-id`, so clicks and marks work on them. Everything measured stays on the map's own shapes
  (dots, label points, views), except "N km off" (`distance.ts`), which uses the asked country's detail when it is there.
- `setupTests.ts` makes the detail files fail, so tests see the map's shapes unless one spies on `detailLoaders`.

## Paper (ADR 0048)

- `usePaper(land)` gives two layers, under and over the SVG; the map calls `paper.move` on every view, and `hold` and
  `settle` round gestures. `land` comes from `landOf(shapes, detail)`.
- The sea's names (`seaNames.ts`) must never hold a country's name.
- Colours are the `--map-*` tokens, read when drawing.
- Until its first drawing the map is hidden; `onWaited` takes that time off the question's clock.
- jsdom has no workers, so tests have no paper.

## Keyboard (ADR 0005)

The map can be played with the keyboard and a screen reader: `WorldMap`'s `description`, `nameOf`, `focusTarget`. A keyboard
answer's point is the country's `labelPoint`.
