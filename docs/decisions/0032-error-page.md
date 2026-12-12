# 0032. The error page: run aground

- **Status:** Accepted. Adds to [ADR 0018](0018-design-system-atlas-page.md) (Screens,
  "A motif per page").
- **Date:** 2026-12-11

## Context

`app/ErrorBoundary.tsx` (inside `AppShell`, round the routed screen, cleared on every
navigation) caught a crashed screen and showed a bare section: "Something went wrong",
the error's raw message and "Back to menu". It was the one page left without the atlas
look, and its raw message (e.g. "Cannot read properties of undefined") meant nothing to a
player and read as if they had done something wrong.

Three motifs were drawn and shown by day and by night: a wreck on a sea chart, an errata
slip pasted over the page with the raw message printed on it, and an ink blot spilt on a
half-drawn plate. The wording, the raw message and the way back were shown as choices
beside them.

## Decision

- **Run aground: the wreck on the chart** (`screens/motifs/Wreck.tsx`). A crash is a
  wreck: a piece of sea chart in a degree-bar frame, like the not found plate, with
  soundings, dotted depth contours, a corner of land and "Foul ground", and the course
  (dashed) running into the chart symbol for a dangerous wreck (a hull line with three
  crossing strokes) in a dotted survey-red danger ring, marked "Wk". Fixed artwork, the
  same on every crash; hidden from screen readers.
- **Motion:** when the page shows, the course draws in, the wreck appears where it ends,
  then the danger ring dots in round it (about 2 s, CSS only). With animations off the
  end state shows at once. Nothing waits for it.
- **Wording:** the heading is "Run aground"; the tab title stays plain, "Something went
  wrong — Geo Quiz". The note says it was a fault in Geo Quiz, nothing the player did.
- **The raw message** goes in a closed "Details for a bug report", in monospace, for a
  player who wants to report it. It is still logged to the console as before.
- **Try again reloads the page** (`window.location.reload()`, behind `app/reloadPage.ts`
  so tests can mock it). A reload brings fresh code, so it also mends a lazy chunk that
  failed to load after a new deploy; clearing the error and drawing the same screen
  again would mostly crash the same way. A round being played goes on after the reload
  ([ADR 0029](0029-leaving-a-round-and-coming-back.md)), and on a play page the page says
  so ("Your round is kept: trying again goes on with it.") when the tab holds one.
- **The way back** is "← Back to the atlas" to `/`, worded as on the not found page
  (was "Back to menu").
- **Focus goes to the heading** when the page shows (`tabIndex={-1}`), so a screen reader
  says what happened; the old `role="alert"` section is gone.

## Consequences

- Every page now has the atlas look; the error page and not found are relatives (a
  framed plate, a plain way back) with motifs of their own.
- A crash on a game page keeps that page's calm background (no contour paper, ADR 0018):
  the plate is the only picture there.
- The error page reads the round slot (`useWaitingRound`), so it needs the
  `AuthProvider`, which `AppShell` always has.
