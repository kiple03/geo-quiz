# 0025. Every round loads the world map; the round draws the inset; bests read at the start

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

[ADR 0018](0018-design-system-atlas-page.md) gives the capital and flag questions an
inset map that glides to the answered country, and ends every round, in every game,
with a map of the round and a log, plus "New best" when the round beats the player's
best for its settings. Three things it left open:

- The capital and flag games never loaded the world map
  ([ADR 0007](0007-multiple-choice-and-datasets-per-mode.md): a mode lists the datasets
  it needs), but now both their questions and every results screen show it.
- The inset must glide from question to question, so it must not be rebuilt for each
  one, while each question's `Play` component is new
  ([ADR 0003](0003-frontend-structure.md)), and the flag games' start-screen specimen
  renders `Play` too.
- "New best" compares the round with the player's earlier best, but the round is saved
  as soon as the results show; bests read after that may already contain it.

## Decision

### Every round loads the world map

`GameScreen` loads the world map for every round, on top of the mode's own
`datasets`: about 94 KB gzipped, cached once loaded. `GameMode.datasets` still says what
a mode's questions need; the map for the inset and the results is the round's. If only
the map fails to load, the round goes on without the inset and the results map: a
mode that doesn't list it never needs it.

### The round draws the inset, outside `Play`

A mode asks for the inset with `GameMode.inset` (`'country'`, or `'capital'` to mark and
name the capital). `RoundView` draws it once per round, beside the question, so it
lasts from question to question: answers and questions only change one group's
transform (a CSS transition) and the marks, and the map is rebuilt only for a new size.
A new width (a resized window) jumps without the glide; a new height alone, the
question column growing as a long sentence wraps, keeps gliding to the new place. The mode's parts join the round's grid (`.round-question` is
`display: contents`), so the prompt spans the card and the answer, feedback and "Next"
sit beside the inset; their heights are reserved, so the inset seldom changes size.
The start screen's specimen renders `Play` alone, so it never shows an inset.

The inset zooms to the bounds of a country's largest part (`MapShape.labelBounds`),
never the box round all its parts. In capital games it zooms to the part with the
capital and the capital itself (`partBoundsAt`), so the mark is always in view: Port
Vila is not on Vanuatu's largest island, and South Tarawa is on no island the 1:50m
map has.

### Bests are read when the round starts

A logged-in player's bests are read when a round starts (`RoundView` mounts once per
round). The results compare the round with the best for exactly its settings
(`bestFor`), by the leaderboards' rule ([ADR 0014](0014-leaderboards.md)): a higher
score, or the same score in fewer tenths of a second. "New best" shows only once the
round is saved, so it is on record; never for a first round with these settings, and not
when the best read is this round. The round is saved only once the bests are read
(`RoundSaveNote`'s `ready`): a round kept while logged out is saved as the player logs
in, at the same time as the bests would be read, so the bests could already hold it.
The cartouche presses in at the end of the replay, counted from when the results
showed, or at once if the save took longer.

## Consequences

- The capital and flag games load more data before their first round, once.
- A new game mode gets the inset by setting `inset`, and the results map and log
  without doing anything.
- Each round start makes one `GET /api/rounds/mine/bests` for a logged-in player.
