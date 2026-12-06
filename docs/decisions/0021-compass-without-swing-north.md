# 0021. The login compass doesn't swing north

- **Status:** Accepted. Supersedes one part of [ADR 0018](0018-design-system-atlas-page.md)
  (Screens, "A motif per page": the compass "swings north on success").
- **Date:** 2026-12-06

## Context

[ADR 0018](0018-design-system-atlas-page.md) gives the Log in card a compass whose needle
spins at a wrong password and swings north on success. But a successful login goes
straight back to the page the player came from, so the swing would never be seen. Showing
it would mean holding the player on the login page for the swing (about 0.6 s), and ADR
0018 (Motion) says animations never cost the player time.

## Decision

**The compass only reacts to a login that was turned down.** The needle spins and ends
somewhere new, and the card shakes a little. A successful login leaves at once, as
before.

- Any refusal counts (a wrong password, too many attempts, the server down), not a form
  the browser stopped because a field was empty.
- With animations off, the needle points where the spin ends and the card stays still.
  The error above the form says what happened, as before.

## Consequences

- Logging in never waits for an animation.
- The compass needs nothing from the login itself, only to know that it failed
  (`CredentialsForm`'s `onRejected`).
