# 0059. A progress globe with flags, drawn with WebGL

- **Status:** Accepted. Supersedes in part [ADR 0057](0057-my-page-and-the-progress-globe.md) (how
  the globe looks and is drawn, the words, the head of the page). Its rule and its counting stay.
- **Date:** 2026-12-23
- **Issue:** #107
- **Pictures:** [docs/previews/progress-globe/](../previews/progress-globe/README.md)

## Context

Testing the first globe showed what it lacked: its colours were pale, the flags and capitals maps
looked like the countries one, zooming in lost the globe, and it was not on the first screen. A
mist over the undiscovered countries was drafted, approved and then dropped again.

## Decision

- **The page** has its name, the counts, a switch between three globes, the globe, its key and the
  regions beside it, all on the first screen. The two tabs are beside the name. The player's island,
  name and totals moved to the Scores tab.
- **The words** are Discovered, Spotted and Undiscovered ("not yet" before).
- **Undiscovered countries stay bare paper, spotted ones hatched in pencil,** on every globe. No mist.
- **Three globes.** Countries in their region's colour, stronger than before (`--globe-*`, the
  site's `--tint-*` stay). Capitals add a dot, and the name where there is room. Flags fill the
  country, 30% toned as if printed; parts far away have a flag of their own, small countries a
  round one.
- **A region's small map** shows progress for its own countries only; the land around them is plain.
- **It stays a globe when zoomed.** Angles from its middle are stretched, so the edge is always the
  horizon.
- **It turns slowly until touched**, can be flicked, and shows the name of the country pointed at.
  It follows the animation setting, and draws nothing while it is still.
- **Old paper** behind both tabs in place of the contour lines: two small pictures, day and night.
- **WebGL 2** draws it. The worker of ADR 0048 paints one still picture at a time and can't bend
  flags round a globe while it is dragged. A worker paints the land flat, in strips; the page hands
  the graphics card a strip a frame, and shows the globe once all are there. Dots, names and
  outlines are a 2D canvas over it. No library.
- **Without WebGL 2** or canvases in workers, a plain globe is drawn, with region colours in place
  of the flags. If the graphics card drops the globe, it is made again; if that
  goes on while the page is in sight, the plain one takes over.

ADR 0048 still holds for the flat maps and the globe beside capital and flag questions.

## Consequences

- **Positive:** Turning and zooming cost the page almost nothing, whatever is on the globe.
- **Negative:** A second way of drawing globes, with shaders, and a fallback to keep working. It
  takes graphics memory: the textures are half as wide on phones.
- Tests can't see the globe, as jsdom has neither WebGL nor canvas: look at it in a browser after a
  change. What it shows is in the list of regions too, which is tested.
