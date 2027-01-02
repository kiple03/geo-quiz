# 0088. A lantern for the days in a row

- **Status:** Accepted. Supersedes in part [ADR 0067](0067-voyage-on-the-home-page.md) (the days in a row in the
  red foot, and left out at none).
- **Date:** 2027-01-02
- **Issue:** #242

## Context

The days in a row on the Daily voyage didn't look like a streak. On the home page the number gave way to the score once
the round was finished, and "Day 2" on the voyage page read like the day of the trip.

## Decision

- Both pages say "2 days in a row", before and after the round, also "0 days in a row". The day of the trip is never
  shown as a number. How the days are counted stays as it is (ADR 0068).
- A ship's lantern burns beside it: low until today's round is finished, then bright. Without days in a row it is out,
  and it smokes until the journal has shown the storms of the missed days.
- On the home page it hangs from the painting's frame, with the words on a slip of paper. On the voyage page it stands
  under the title.
- It is painted like the voyage, in dark copper with purple shadows. Marius picked it over the journal's red line and a
  brass medal, over four other kinds of lantern, and over a shiny one and one in pen.

## Consequences

- The lantern covers a corner of the painting; in the narrow frame on a laptop that can be a part of a landmark.
- It adds about 38 kB to the first visit of the home page: the lantern, one glass and the slip of paper.
- Only transforms and opacity are animated, so a burning lantern draws nothing anew.
