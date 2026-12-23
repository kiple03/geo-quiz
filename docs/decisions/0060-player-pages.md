# 0060. A public page for every player

- **Status:** Accepted
- **Date:** 2026-12-23
- **Issue:** #113
- **Pictures:** [docs/previews/player-pages/](../previews/player-pages/README.md)

## Context

The leaderboards name the other players, and there the trail ended. Since ADR 0057 every player has
a globe worth looking at, which nobody else could see.

## Decision

- **Every player has a page,** `/players/Ida`, open to anyone, logged in or not. The islands and names
  in the leaderboards' tables lead there. There is no list of players and no search. The player's own name
  leads to Discoveries.
- **What it shows:** island, name, the day they registered, rounds and perfect rounds, their best
  places on the leaderboards, and their globe with the regions, as on Discoveries.
- **What is never sent:** single rounds and answers, when they last played, the time of day they
  registered, the email address, the account id. The server's answer (`PlayerPage`) holds only what
  the page shows, and a test lists its fields: a new one is a decision, and a line on the privacy
  page.
- **Hidden players have no page.** The answer is the same 404 as for a name nobody has, so it
  doesn't tell that a hidden player exists.
- **Best places** are those the boards show (the top 20), Fill the map's too: the best rank first,
  then the board with the most players. Five, and a button that unfolds the rest.
- **The key's "Discovered"** is a small piece of map in all five region colours, on every globe
  here and on Discoveries: one colour made the other regions look undiscovered.
- **How far ahead they are:** a logged-in player reads "Ida has discovered 27 countries you
  haven't.", for the chosen globe. Counted on the server. No list of them, no marks on the globe and
  no page comparing two players. It is left out when there is nothing to say.
- **Worked out when read,** like the globe and the boards (ADRs 0014, 0057): no migration. That
  costs more than other requests, so it has an address limit of its own (ADR 0015), 30 a minute.

## Consequences

- **Positive:** Nothing new is stored. The globe and the list of regions are one component on both
  pages.
- **Negative:** More about a player is public than a name on a board. The privacy page says so, and
  hiding a player (ADR 0014) now hides their page too.
- Finishing rounds, streaks and trophies (#107, #109, #110) can go on this page later. Whatever
  counts as a round played must be the same here and on the player's own page.
