# 0087. On a phone the map is the whole screen

- **Status:** Accepted. Supersedes, on a phone, the map's height and the places of the question and the answer of
  [ADR 0036](0036-round-on-one-screen.md), and for Find the country and Find the city the first view and height of
  [ADR 0081](0081-the-world-on-a-phone.md). Changes the next question's view of
  [ADR 0062](0062-calmer-zoom-between-questions.md) for that first view.
- **Date:** 2027-01-02
- **Issue:** #241

## Context

On a phone the map kept a wide shape: 216 px high for the world and about 290 for a region, of 664 that a phone shows. The
rest was empty paper, and the world's land was so small that most questions began with zooming in.

## Decision

- **Up to 560 px wide, a map round is the map,** from edge to edge in its degree bars: Find the country, the regions,
  States and counties, Find the city, and the Daily voyage's map questions. The site's header and footer are hidden while a
  question is on screen; "Leave round" is on the question's card.
- **The question is a card at the top, the answer and "Next" one at the foot.** Every view keeps clear of them: what a map
  starts on, and what it brings into view after an answer. Alaska and Hawaii are a low strip under the answer's card.
- **A round of the whole world starts on Europe, Africa and the near half of Asia,** with the land about three times as
  wide as before. About 125 of the 197 countries are in that view, and the others a drag away.
  Zoomed out, the map still shows the whole world. With territories it is the same, as any place can be dragged to.
- **The next question starts where the player had dragged the map to,** not back on Africa. It still never depends on
  what is asked.
- **Answering by typing, the map fits above the open keyboard,** as in Fill the map, with the marked country in view.
- **Fill the map** has the field, the count and the clock on one line, and the map takes the height that is left.
  It shows the whole world, as the point is to see it fill. The regions are one slim row, and a tap opens one's flags.
- **Overland** is as it was, without the site's header and edge to edge.

Rejected: a taller map under the header and the question (A), as a third of the screen was still not map; the whole world
first, which leaves the land as small as it was between empty sea and Antarctica.

## Consequences

- A region's land is only about 16 % wider, as the phone's width limits it; the height shows more round it.
- In the Daily voyage's round the site's header comes and goes between map questions and the others.
- The query for a phone is in `map/phoneWorld.ts`, and again in the CSS of the map rounds, Fill the map and Overland.
