# 0050. Turkey counts as Asia

- **Status:** Accepted. Supersedes "Turkey is in Europe" in [ADR 0024](0024-start-screens-and-game-tiles.md), and how
  [ADR 0047](0047-fill-the-map-build.md) ranks bests (its board is unchanged).
- **Date:** 2026-12-22
- **Issue:** #143

## Context

ADR 0024 moved Turkey from Asia, where the source has it, to Europe, as geography quizzes often
ask it there. Moving Russia to Asia was considered too: most of it is north of the Asia map's
frame, and its capital and most of its people are in Europe.

## Decision

Turkey keeps the source's region, Asia. Russia stays in Europe. No region is changed by hand
any more. Europe has 46 countries and Asia 48; the world stays 197. The map frames don't change.

Saved rounds and games stay where they are, with no migration. A Fill the map best is now the
game with the fewest countries missed, then the fastest, not the one with the most found: an
old 46 of 47 in Europe must not outrank a full 46 of 46.

## Consequences

- An old full map stays a full map: it is compared with a new one by time alone, so an old 47
  of 47 in Asia is likely to stay ahead of a full 48 of 48.
- A Europe round or map begun before the deploy that includes Turkey is refused when saved.
- A Europe or Asia map left unfinished across the deploy starts anew.
