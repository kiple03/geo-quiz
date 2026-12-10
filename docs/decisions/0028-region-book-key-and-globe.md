# 0028. The region book: a map key and the turning globe

- **Status:** Accepted. Supersedes "The region book" and the Capitals tile's picture of
  [ADR 0024](0024-start-screens-and-game-tiles.md), and its line that the start screen's
  globe no longer turns.
- **Date:** 2026-12-10

## Context

ADR 0024 moved the region choice to the home page only, onto an atlas with paper slips
on top, a page turn and a hand-drawn sketch of each region. The start screen's globe,
which used to turn to each newly chosen region, became still: the region can't change
there. Turning to the chosen place was the part players noticed, and it now had nowhere
to happen. The book was also wider than a book (each page wider than tall).

## Decision

### The book

`screens/home/RegionBook` stays the only place the region is chosen, as a taller book:
each page a little taller than it is wide.

- **Left page: a map key.** A ruled box with "Key" lettered into its top edge (as on the
  settings page, [ADR 0026](0026-settings-page-and-answering-time.md)), one row per
  option: Whole world, then the regions in menu order. Each row has a hand-drawn swatch
  in the region's tint (`Region.tint`, `WORLD_TINT`; Rough.js, hatched, filled once
  chosen), the name, and how many places a round there asks: its countries, or with
  territories when that setting is on ([ADR 0027](0027-countries-and-territories.md);
  the home page keeps it in its URL). The rows are the region's radio buttons
  (a fieldset "Region"). The slips go.
- **Right page: the globe.** The start screen's globe (`game/start/globeDrawing.ts`),
  drawn as the page's plate: water-tinted sea, the chosen region's countries in its tint
  (its territories too only when they are asked),
  degree ticks round the rim and the region's name lettered along the top of it. On a
  new choice it turns to the region's `centre` (900 ms, eased). For the whole world it
  turns to `WORLD_CENTRE` and then keeps turning slowly, once in 80 s. Decoration:
  `aria-hidden`, since the key names the choice.
- **Animations** follow the setting (ADR 0018, Motion): with them off, the globe jumps to
  the region and the world stands still.
- **Phone:** one page, the key above the globe.

The region sketches, the page turn and the lettered title go: `bookDrawing.ts` is
removed, and `atlasSketch.ts` keeps only what the game tiles' pictures use.

### The globe keeps small countries

Both globes thin the map's shapes to a point per degree. That flattened small countries
to slivers (Djibouti) or nothing (Lebanon, Luxembourg, Singapore), which showed once the
book's globe was the page's plate. A shape now keeps at least a point every eighth of its
own size; only shapes under 0.3° across (under 1px) are left out.

### The Capitals tile's picture

The Capitals tile no longer shows the region's capitals as dots on a bare graticule (ADR
0024): it shows one country alone, hatched on a faint graticule, its capital starred in
a ring and named. It is another country than Find the country's (`TileSample.capital`),
so the two tiles don't look alike.

### The start screen's globe stays still

The start screen shows the region read-only, so its globe faces it and doesn't turn
(ADR 0024). The turning code lives with the book's globe; both draw with
`globeDrawing.ts`.

## Consequences

- **Positive:** Choosing a region shows where it is, on the page where it is chosen. The
  key shows every region's colour and size before choosing. The book reads as a book.
- **Negative:** The hand-drawn region sketches, a distinctive piece of ADR 0024, are gone.
  The home page draws the globe every frame while it turns, and keeps turning for the
  whole world (only with animations on).
