# 0082. Outlines names no territories on its start page

- **Status:** Accepted
- **Date:** 2026-12-29
- **Issue:** #220

## Context

Outlines' line naming the territories (ADR 0027) is long and says little that the "Countries" chips don't.

## Decision

A game may leave out that line (`namesTerritories: false` in `games.ts`). Outlines does. This replaces ADR 0027's line
for that game; the other games keep it.
