# 0064. The globe only fills up

- **Status:** Accepted. Supersedes in part [ADR 0057](0057-my-page-and-the-progress-globe.md) (a miss
  took a country one step back).
- **Date:** 2026-12-24
- **Issue:** #107

## Context

A wrong answer took a country back from discovered to spotted, and from spotted to undiscovered. A
player who had filled a part of their globe expected it to stay: what they discovered was taken away
by one slip.

## Decision

- **Nothing ever goes back.** A country is spotted once it was right in one round, and discovered once
  it was right in two, whatever was missed before, between or after. A miss changes nothing.
- **"Faded back" is gone** from the results, and `faded` from the `globe` in the answer to
  `POST /api/rounds`.
- **For the rounds already saved too.** The globe is worked out from them when read, so countries that
  had gone back return by themselves. No migration.

## Consequences

- **Positive:** The globe is a collection that only grows, and a region that is finished stays
  finished.
- **Negative:** It no longer shows which countries a player has forgotten.
