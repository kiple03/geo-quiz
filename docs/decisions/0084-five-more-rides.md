# 0084. A paddle steamer, a submarine, a rope bridge, yaks and a reindeer sledge

- **Status:** Accepted. Adds to [ADR 0086](0086-balloon-train-and-forest-walk.md).
- **Date:** 2026-12-30
- **Issue:** #109

## Context

Five more pairs of countries get a crossing of their own in the Daily voyage. Unlike the balloon and the train these rides have
legs, a wheel or a propeller that turn. One goes on under water, where another painting lies; on one the crew walks behind two loaded
yaks; and after one the crew is still on its yaks when the day ends.

## Decision

- **They are crafts as in ADR 0086**, with their pictures from the day. `crewUrl` of these is a sheet of six pictures of it on its way
  with the crew aboard. While only some of them are on, cuts of its first picture lie over the empty one.
- **Under water is a view of its own** (`Dive`), as wide as the player's, that comes up over the painting while the painting slides up.
  The submarine is there twice, above and below the line, each cut at the water, so the whole reads as one. It is only in the page during
  the ride. The painting has as much sea between the piers as the ride takes, so nothing has to jump; the mist in the middle of it is
  where one country's sea goes over into the other's.
- **A pack** (`Stretch.pack`) is a craft that nobody rides: it keeps its distance in front of the crew, and stays where it stops.
- **The crew may rest on a craft** (`rest.craft`): it sits there the evening after, and the next day begins with the same craft.
  It lies or stands still then, a steamer without smoke.
- **A submarine dives if it has a `reef`**. Without one it sails on the water, as from where the crew rested in it.
- **What goes on the ground follows it** (`feet`, with the day's `ground`), so that yaks can cross a hanging bridge.
- The crew walks behind a steamer or submarine, on the pier.

Rejected: canvas, as in the draft page (ADR 0068 chose plain pictures for phones); a vertical painting for the submarine's day, which would
make every day's painting taller.

## Consequences

- **Positive:** More days with any of these need no release.
- **Negative:** Such a day's pictures are 0.3 to 1.1 MB more, on that day only. The way takes 15 to 27 seconds. A page that was open since before this
  lets the crew walk, also over the water, until it is loaded again.
