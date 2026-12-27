# The home page

`MainMenu` (ADR 0024): the title card, the way into the Daily voyage (`VoyageStrip`), the book with the regions
(`RegionBook`, ADR 0028), then `tileGroups()` as tiles.

- On a phone the first game must be on the first screen (ADR 0040).
- The region and `territories` stay in the URL and in the links, so they carry to the next game.
- `BookGlobe` sets its paths on the elements each frame, not by React.
- A tile's picture is drawn for the chosen region (`tileSamples.ts`, `atlasSketch.ts`); its best is for exactly the
  region and territories setting shown.
- The home page keeps a place for the voyage only when there may be one (`game/voyage/voyagePlace`).
- The book's swatches are drawn in stand-in colours, which CSS paints over (`keySwatch.ts`).

## The intro (ADR 0051)

- `Intro` comes by itself once per browser (`settings/intro.ts`), and from the header's folded map through router state
  (`introState.ts`). `MainMenu` takes the request out of the history entry, so Back or a reload doesn't show it again.
- A step lights the element with its `data-intro` and makes everything else `inert` but the header's button.
  `introLayout.ts` (pure) says where the card goes.
- `renderApp` marks it seen unless `firstVisit`.
