# 0020. Day by default, night as a choice

- **Status:** Accepted. Supersedes one line of [ADR 0018](0018-design-system-atlas-page.md)
  (Colour: "Night follows the device's colour-scheme preference, as today"). The setting
  moved from the footer to the settings page ([ADR 0026](0026-settings-page-and-answering-time.md)).
- **Date:** 2026-12-06

## Context

[ADR 0018](0018-design-system-atlas-page.md) designs every page as an atlas page: buff
paper, sepia ink, paper grain, hatching, country tints and an ochre highlighter. All of
it was designed and checked by day; night is the same sheet under a lamp, with darker
tints and a lighter grain. ADR 0018 let the page follow the device's colour scheme, so a
player whose device is set to dark never sees the atlas as it was designed, without
having asked for night.

## Decision

**Day is the default.** Night is something a player picks, in a theme setting in the
footer of every page, next to the animation setting: "Day", "Night" and "Like my
device" (which follows the device's colour scheme, as before).

- Kept like the animation setting: in this browser's `localStorage`
  (`settings/theme.ts`), for the rest of the visit where storage is blocked, and other
  open tabs follow a change. No account needed.
- `data-theme="day|night|device"` on `<html>`. CSS sets `color-scheme` from it, so
  the `light-dark()` tokens stay as they are; the night grain moves with it. With
  "Like my device", CSS follows the device itself.
- An inline script in `index.html` sets the attribute before the first paint, so a
  night player never sees a flash of day. Without it (scripts off), the page is day.

## Consequences

- A new visitor sees the atlas as designed, also on a dark device.
- Players on a dark device who want night pick it once per browser.
- Code that needs to know the theme reads the setting or the attribute, never
  `prefers-color-scheme` alone. CSS for night is written twice: under
  `[data-theme='night']`, and under `[data-theme='device']` inside
  `@media (prefers-color-scheme: dark)`.
