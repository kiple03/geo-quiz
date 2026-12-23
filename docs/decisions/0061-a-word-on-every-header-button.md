# 0061. A word on every header button

- **Status:** Accepted. Supersedes in part [ADR 0026](0026-settings-page-and-answering-time.md) (the
  compass alone for Settings) and
  [ADR 0058](0058-discoveries-and-header-buttons.md) (Discoveries as the globe alone on small screens).
- **Date:** 2026-12-24
- **Issue:** #161
- **Pictures:** [docs/previews/header-menu/](../previews/header-menu/README.md)

## Context

On a phone the header mixed bare icons (a globe, a compass) with the word "Leaderboard". A new player
couldn't tell what the icons were for.

## Decision

- **Every button has an icon and its word**: Discoveries, Leaderboard, Settings and the player's name.
  Leaderboard gets hills with a flag, like the hills above a board.
- **Up to 900px wide the word is under the icon.** "Paper Globe" is then the globe with "Home", and
  the intro's folded map says "Intro". On wider screens the folded map stays without a word, alone in
  the corner. Logged out with full words, the row is too wide just above 800px, hence 900.
- **Settings stays in the header**: it works without an account.
- **The menu under the name has Account and Log out**, each with an icon.
- **Logged out on small screens there is one "Log in"**, under a dotted island that nobody has
  surveyed yet. Its page leads to Register. Wider screens keep both.
- **No button moves between pages.** The home page has no "Home", so nothing in the row may take its
  size from the room that is left: a long name is cut at a fixed width per screen size.

Rejected: Settings in the menu, with a "Guest" menu for logged-out players; a bar at the bottom of the
screen on phones; a cup for the Leaderboard.

## Consequences

- **Positive:** Nothing has to be guessed, and phones and laptops have the same buttons. The header is
  as high as before.
- **Negative:** The words on phones are small (11px, 10px below 360px), and there a name longer than
  about eight letters is cut. Registering from a phone's header takes one more tap.
