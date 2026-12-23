# 0057. My page, with a globe of the countries a player has discovered

- **Status:** Accepted
- **Date:** 2026-12-23
- **Issue:** #107 (its first part; the finishing rounds come later, with an ADR of their own)
- **Pictures:** [docs/previews/my-page/](../previews/my-page/README.md)

## Context

A player's rounds were only lists of scores. Nothing showed what they know by now, or which
countries are left, and nothing grew from one round to the next.

## Decision

- **Three steps.** A country is _not yet_, _spotted_ (right once) or _discovered_. A right answer
  goes one step on, a miss one step back ("faded back"), in the order the rounds were saved. So a
  country has to be right in two rounds, and one that is forgotten comes up as work again.
- **Three maps:** countries (Find the country), capitals (both capital games) and flags (both flag
  games), whatever the answer method. Fill the map doesn't count: it is its own thing.
- **197 countries.** Territories are on no globe (ADR 0027), but the countries in a round with
  territories count.
- **Worked out when read, not stored.** Every answer is saved already (ADR 0012), so
  `GET /api/progress/mine` goes through them in one query. Rounds from before this count from the
  first day, the rule can change without a migration, and it can't disagree with the rounds. The
  answer to `POST /api/rounds` adds `globe`: what that round changed.
- **My page** is `/me`: island, name, since when, rounds played and perfect rounds, then two tabs,
  Globe and Scores. The tabs are pages of their own; `/scores` keeps its address, and the account
  menu has "My page" in place of "My scores". Going from tab to tab replaces the history entry, so
  Back leaves the page. "Games tried" is gone from the totals.
- **The globe** is the printed one of ADR 0048, drawn by the same worker, with countries in their
  region's colour. Four shades of it keep neighbours apart, spotted countries are hatched in pencil,
  small ones are dots (ADR 0037). It turns, zooms and can be tapped; only its disc takes drags, so a
  phone scrolls past at its sides. While it moves it is drawn more simply, and in full at rest.
- **The regions** beside it have a small map, the counts, and opened every country by state. The list
  says all that the globe shows, so the globe itself is hidden from screen readers. A finished
  region gets a compass star.
- **Elsewhere:** the results say what the round changed ("On your globe"), and the home page's open
  book has the three counts for the chosen region. Logged out, neither shows; the results' offer to
  log in says that the right answers go on the globe.

## Consequences

- **Positive:** No migration, and nothing to keep in step. The service takes an account id, so player
  pages (#113) can use it.
- **Negative:** Reading a globe costs more the more a player has played: all their answers each time.
  If that gets slow, the states can be stored then. It has a limit per account (ADR 0015), 60 a
  minute.
- A country that moves region or stops counting changes the numbers at once, without a trace.
