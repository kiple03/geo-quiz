# 0080. Overland

- **Status:** Accepted
- **Date:** 2026-12-28
- **Issue:** #118

## Context

No game asked which countries lie next to each other. Overland gives two countries, and you travel from one to the other
by land by naming the countries on the way.

## Decision

- **A game of its own** (ADR 0074), `/games/overland` and `/play/overland?length=long`, under Other modes, about no
  region. It is `unranked`: only the player's own best counts.
- **A country counts on the route if it borders one that is reached from the start.** Bordering the destination isn't
  enough: the way is made in order, as a journey is. One that doesn't border is told, shown on the map for a moment and counted. It can be named again once it borders, and
  costs again.
- **Scored like golf:** every country more than a perfect (shortest) route has is one too many, detours and wrong ones
  alike. How many a perfect route has is never shown while playing: it gives much of the route away.
- **A name counts only on Enter**, as each costs a country. A misspelling, an unknown name, a territory and a country
  already reached are free. The clock starts when the journey shows, or planning the way first would be free.
- **"Show a country +1"**, beside "Give up", is for a player who is stuck: it names the next country on a shortest way on
  from what they have reached. It costs that country and one more, so a journey with one shown is never perfect. On a phone
  its row stays above the open keyboard.
- **The lengths** are the countries between the ends: Short 2 to 3, Medium 4 to 6, Long 7 to 10. The ends are at least 2,000 km²,
  to be seen on the map, and not in Oceania, where only one border is.
- **The borders** are the dataset's, between countries only. Spain and Morocco don't count: they meet only at Ceuta and
  Melilla, and with them most ways into Africa would go over the strait. Nor do France and Brazil or Suriname, by French
  Guiana. Naming one of these is free and says why: the player isn't wrong.
- **The map** (`OverlandMap`) is blank land, as the hard map of Fill the map, on which the countries named appear with a
  straight line from capital to capital. The line is the way the player went, detours too, never a shorter one through the same countries. One that would lie on top of another bends. It goes round by Cabinda, Kaliningrad, Nakhchivan, Borneo, Timor or New Guinea where two countries meet
  only there. That piece then has an outline, and its name with the country it is part of, if there is room. It never zooms in on one country, and a huge end doesn't fill it.
- **The goal is a checkered flag:** its country is filled with hand-hatched squares in ink, smaller in a small country. "Start" and "Goal" are over the names above the map, not on it.
- **On an upright phone the field is under the map**, unlike in Fill the map: the keyboard comes up from below, so the field
  stays by it and the map isn't covered. The title gives its room to the map.
- **The results are calm:** the player's count over the best possible as two bars, a hand-hatched block for each country and
  red for each one too many; after giving up, only how many were left. The list marks what each extra country was: too
  early, not bordering, a detour or shown. Only the list of the route on the map shows, the length is chosen on the start
  page, and there is no "New best", as no two journeys are equally hard. A perfect one gets a stamp.
- **The perfect routes are one list**, with the countries to choose from at each step, and the map shows the one chosen.
  There can be 140 of them between two countries, mostly the same choices combined, but never more than five
  countries at a step.
- **The account keeps the best per length** (`overland_bests`): the fewest extra, then the fastest. The client sends the
  countries named and how many were shown, and the server makes the journey again to score it. Journeys given up aren't saved.
- **What the typing games share** is now shared code rather than copied: the slot a round is kept in (`game/keptSlot`),
  the note on saving (`game/OwnSaveNote`), the bests (`game/useOwnBests`), the owner of a round and the room for
  typing on a phone.

The first visit of the home page grows by about 3 kB of 701 (gzipped).

Rejected: a leaderboard; curved lines between the capitals; counting a name as soon as it is typed; building the way from both ends, or a
choice of the two.

## Consequences

- The borders and the lengths are in `game/overland/routes.ts` and in the server's `Borders` and `JourneyLength`. A change
  of either, or of the dataset's borders, goes in both, and old bests stay as they are.
- A journey left unfinished isn't offered when the borders have changed since.
- The privacy page says what is kept.
