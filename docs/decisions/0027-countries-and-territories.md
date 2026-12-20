# 0027. Rounds ask about countries; territories are a setting, with boards of their own

- **Status:** Accepted. Rounds with territories are on no leaderboard any more
  ([ADR 0045](0045-fewer-leaderboards.md)).
- **Date:** 2026-12-10

## Context

`countries.json` has 237 places, and every game asked about all of them. 194 are
independent states (the source's `independent` flag, the same 194 as its `unMember`).
The other 43 are territories such as Greenland, Puerto Rico, the Faroe Islands and
French Polynesia, which most players don't think of as countries, and the Americas and
Oceania have many of them (16 and 10). Issue #70 (backlog item 10) asks for rounds of
the "real" countries by default, with the player able to include the rest.

What shapes the choices:

- **Each region needs at least 10 places for a board** ([ADR 0014](0014-leaderboards.md)).
  Splitting on area fails Oceania: independent states of 1 000 km² or more leave it 7,
  of 500 km² or more exactly 10. Independent states alone leave every region 14 or more.
- **Independence is not the whole answer.** The source marks Palestine, Taiwan and
  Kosovo as not independent. Each is recognised as a state by many countries, and
  players expect them in a countries quiz; leaving them out with Greenland would be a
  political statement the game shouldn't make.
- **Scores must stay comparable** ([ADR 0022](0022-answer-methods.md)): 47 European
  countries is a different game from 52 places, as typing is from picking.
- **The server checks every saved round against the data** ([ADR 0012](0012-saved-rounds.md)).

## Decision

### Which places are countries: `Country.isCountry`

`data/build.ts` writes a new field, `isCountry`: true for an independent state, and for
the three places on its hand-kept list `COUNTED_AS_COUNTRIES` (Palestine `PSE`, Taiwan
`TWN`, Kosovo `UNK`). The build fails if a listed id is missing from the data or is
already independent, so the list stays short and honest. Every other place is a
**territory**. The frontend and the backend both read the field; neither has its own rule.

| Region   | Countries | With territories |
| -------- | --------- | ---------------- |
| World    | 197       | 237              |
| Africa   | 54        | 57               |
| Americas | 35        | 51               |
| Asia     | 47        | 49               |
| Europe   | 47        | 52               |
| Oceania  | 14        | 24               |

### A round setting: `territories`

`RoundConfig.territories`, false by default: a round asks about countries only. In the
URL as `?territories=on`, only when on, next to `region` and `answer` (`game/settings.ts`,
`roundSearchFor`, `leaderboardLink`). `game/setup.ts` `applyRoundFilters` applies it to
every mode and method, so places a round leaves out are neutral land on its maps
(`countryIdsInRound`), and multiple-choice options come from the same pool. A typed
answer may still name a territory ("That's Greenland"); it is only never asked.

Every mode's samples (the specimen, the home tiles' `tileSamples`) are countries, so
they show in both settings.

The start screen has a "Countries" row of chips below "Answer by": "47 countries" and
"All 52, with territories", with the counts for the chosen region, and a line above
them naming the territories ("Territories not asked: Åland Islands, Faroe Islands,
Guernsey and 2 more."). The leaderboard and My scores get the same choice, as they have
"Answer by".

### Saved with a round, part of a board's key and of a player's bests

As the answer method (ADR 0022):

- `POST /api/rounds` takes `territories` (a boolean, required). In a round without
  territories, a question about a territory is refused (400, `errors.answers[i].targetId`).
  Migration V9 adds `rounds.territories` and gives every existing round `true`: they
  were played with everything included.
- A board is a mode, a method, the world or a region, and the setting:
  `GET /api/leaderboards/{modeId}?method=&region=&territories=` (`territories` required,
  like `method`). A region has a board for a setting when that setting leaves it at
  least 10 places (every region today, for both).
- `GET /api/rounds/mine/bests` gives one entry per mode, method, regions and setting;
  `POST /api/rounds`'s `place` is on the board of the round's setting. Round summaries
  show the setting.
- The home page's tiles show the best over every setting, as over every method; the
  region book counts countries, the default.

## Consequences

- **Positive:** A default round asks what players expect, and every region keeps a
  board. The rule is one field in the data, so the backend's checks and the frontend's
  pool can't drift apart. The territories stay one chip away.
- **Negative:** The default boards start empty: every round saved so far is on the "with
  territories" boards. One more dimension for every board, best and record sheet. The
  three countries on the hand-kept list are a judgement call, written down here.
- **Follow-up:** If players want other lines (microstates, area), they are new values of
  this setting, with their own ADR.
