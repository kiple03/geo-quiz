# 0048. The flat maps look printed on old paper

- **Status:** Accepted
- **Date:** 2026-12-22
- **Issue:** #125

## Context

The game looks like an atlas page (ADR 0018), but its maps were flat areas of colour. Marius
chose the look of an old printed map from a preview, and approved a draft of it on the real maps
([pictures](../previews/paper-map/README.md)). Drawing it takes far longer than a frame, and
dragging and zooming have to stay smooth on phones.

## Decision

### The look

On every flat map: the map game, Fill the map, the map beside a capital or flag question, and the
results; and on the globe beside those questions, which turns into that map. The other globes stay
as they are, and so does the small picture of a country that runs off the map.

- From below: the sea, a grid every 15°, a glow along the coast on the sea's side, the sea's
  names, a dark coast line, the land with its borders and answers, a glow on the land's side, and
  the paper's stains and grain over all of it. The stains and grain move with the map.
- At night the grain is light on the dark map, not dark.
- The names of oceans and seas are placed by hand (`map/paper/seaNames.ts`), the smaller seas only
  once zoomed in. None contains a country's name. "Indian Ocean" hints at India; that was accepted.
- The coast follows the shapes on screen, also the finer ones (ADR 0042). In Fill the map's hard
  mode it is drawn from the one blank land, so no border shows.

### How it is drawn

- **Two layers beside the SVG**, one under it and one over it (`usePaper`). The coast is a line
  under the land, whose fill covers its inner half: no need to work out which lines are coast.
- **A worker draws them** (`OffscreenCanvas`) and hands over finished pictures. The page only puts
  them in place, so a drawing costs no frames. The names are ordinary elements.
- **The drawing is larger than the view**, by up to half a view on each side, and at most 8
  million pixels a layer. While the map moves it is moved and scaled along. It is drawn again
  when the map is still, or sooner if it no longer covers the view or is stretched to twice its
  size. A whole-world drawing covers the view wherever it is dragged.
- **The glows** come from a picture of the land at a quarter of the size: a distance for the sea's
  side, a blur for the land's, both worked out in code, as Safari may lack the canvas `filter`.
- **No `mix-blend-mode`**: the day's paper is a see-through dark brown, which looks nearly the same
  and costs phones less.
- The last drawing is kept for the next question's map, if it covers what that map shows.
- **Before its first drawing a map isn't shown**, only the sea; then all of it fades in. The plain
  map was seen for up to half a second and then changed its look, which looked unfinished. Marius
  chose this over a round that waits as a whole, and over coastlines first
  ([pictures](../previews/paper-map/loading-options.webp)). The first drawing is only as large as
  the view, and the start screens have the worker ready. That wait doesn't count in a round's time
  (`PlayProps.onWaited`). If a drawing fails or takes over 3 seconds, the plain map shows. After
  a failure the page draws no more: maps and globes are plain until it is loaded again.

### The globe

- The same look, with the land plain (tinting it by region was the other option), shade towards
  the edge, degree marks round it, and the oceans' names along the parallels
  (`game/globe/oceanNames.ts`), which fade near the edge. No names on a small globe (phones).
- **A worker of its own** draws it whole for every step of a turn, so the flat map being drawn
  doesn't hold it up. One picture at a time, always the newest asked for: a slow device gets fewer
  pictures, never a slow page. The marks and names in the SVG move when a picture is shown.
- The paper and the shade don't turn, so they are a second picture, drawn once per size and theme.
- **The sea's glow has no threshold here**, unlike the flat maps': it follows how much land is
  near, smoothly. With a distance to the nearest land pixel, small islands' glows went on and off
  as the globe turned, a pulsing Marius noticed at once. The smallest islands now glow faintly.
- Nothing is clipped to the land, and each coast and border is drawn once: that and
  plainer loops made a picture more than twice as fast.

## Alternatives considered

- **Drawing on the page's own thread:** simpler, but a drawing took over half a second on a
  simulated slow phone, a visible stop in the middle of a zoom.
- **SVG filters or a second set of coast paths:** drawn again on every frame of a drag.
- **Only the paper, without grid lines; dark paper at night:** shown as options, not chosen.

## Consequences

- A round's map can be answered a moment later than before: about 0.2 to 0.4 s in a test browser.
- During a fast zoom the coast is soft, and at the edges missing, for a moment.
- Without workers or `OffscreenCanvas` the maps and the globe look as before. All browsers the site's CSS
  already needs have both.
- A new flat map has to add the two layers and call `usePaper`.
