# 0082. Shorter start pages for Flags and Outlines

- **Status:** Accepted
- **Date:** 2026-12-29
- **Issue:** #220

## Context

On a phone, the sample question of a "specimen" start page (ADR 0018) is large and comes before the choices, so "Start
the round" is far down the page. Outlines' line naming the territories (ADR 0027) is long and says little that the
"Countries" chips don't.

## Decision

- **No sample question at a phone's width** (37.5rem). It isn't rendered, so its data isn't loaded there either. This
  replaces, for phones, ADR 0018's "specimen" layout.
- **A game may leave out the line naming the territories** (`namesTerritories: false` in `games.ts`). Outlines does.
  This replaces ADR 0027's line for that game; the other games keep it.
