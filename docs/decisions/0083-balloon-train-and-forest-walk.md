# 0083. A balloon, a train and a walk through the forest between two countries

- **Status:** Accepted. Adds to [ADR 0068](0068-the-daily-voyage.md) (mist between two countries).
- **Date:** 2026-12-30
- **Issue:** #109

## Context

Every two countries of the Daily voyage have mist between them. A few are to have something else: the crew flies in a
balloon, takes a train through a mountain or walks through a deep forest. The mist and the usual rides are in the page
itself; these have large pictures, are seen on one day each, and what they look like is a secret until then.

## Decision

- **Their pictures belong to the day**, like its painting: in the voyage's folder, refused before the day, named
  only once the round is done, and loaded only that day or where the player slides back to it. The page knows the
  two kinds of `craft`, a balloon and a train: their size, seats, speed and how they move.
- **All of the crossing is in the painting of the day it leads to.** The day before ends in the mist as always, so
  nothing tells the evening before that something else is coming.
- **What the crew passes behind** (`front`: trees, a mountain) is a picture over the crew while it travels. It is in the
  painting too, so it isn't loaded later.
- **A stretch with a craft has `ride: null`**, as if on foot. A page that was open since before this knows no craft: there
  the crew walks to the camp and goes on from where the balloon lands. With a new name of a ride it would break.
- The balloon or train stays where it stopped, empty, like the other rides.
- A Sunday's danger leaves while the balloon rises out of it, or before the train sets off.
- Who wasn't there yesterday sees all of it too, from where the view rests in the mist. Other days they see the last
  1,100 px of the way: with a balloon the view would rush past all of the flight to get there.

Rejected: the pictures in this repository (it is public, and every visitor would load them); smoke, sway and
shadow as a film (large, and it can't be stopped at any place).

## Consequences

- **Positive:** New balloons need no release. Days without a craft are as before.
- **Negative:** The way there takes up to 40 seconds with a balloon, against 10 to 25 with the mist; "Skip" is there
  as always. A third kind of craft needs a release before the first day that has it.
