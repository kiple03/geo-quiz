# 0079. Log out hides the player's unfinished round

- **Status:** Accepted. Supersedes, for a player who presses Log out, "a player whose session ends still has
  it" of [ADR 0029](0029-leaving-a-round-and-coming-back.md), and the one kept round of
  [ADR 0068](0068-the-daily-voyage.md).
- **Date:** 2026-12-28
- **Issue:** #210

## Context

A round kept in the tab belongs to the player who was logged in while playing it, and never goes to someone
else who logs in. But with nobody logged in anyone could go on with it, so that a login that ends in the middle
costs nothing. That held after Log out too: the strip under the header still offered the round, and it could be
played on. Marius expected a round to belong to the account it was begun on.

## Decision

- **After Log out the player's round or map is hidden** on the strip, the home page, the start pages and the play
  page, and so are their last results on Back. It comes back when they log in again.
- **Log out in the middle of a round leads to the game's start page.** Staying would mean a new round at once,
  which would take the place of the one kept. Finished results stay on screen.
- **A letter of A to Z ends at Log out,** without asking first: it is played in one go and never goes on (ADR 0077).
  The countries found count for its player.
- **Nothing changes for a login that ended by itself, a server that can't be reached, or a round begun logged
  out.** The browser notes who pressed Log out (`auth/loggedOut.ts`), as the server's answer is the same for both.
- **There is still one place for a round and one for a map:** a new one, also a logged-out player's, replaces the
  hidden one.
- **The Daily voyage follows the same rule,** and keeps a round for each player and one for a guest, so none replaces
  another's. Its clock runs on from the round's start, also while its player is logged out, and a round not
  finished in time is dropped. A guest's round still goes to who logs in the same day, unless they have their own.
- **A finished round whose player is known says "Log in again to save it",** without the offer to register, as no other
  account can save it.

Rejected: "Log in to finish today's round" in place of the voyage's start. Logging out does give a second look at the
day's questions, but so does a second account, and the clock counts it (Marius). Also rejected: dropping the round at Log out, as it costs the player a map that may have taken them many minutes.

## Consequences

- The note is the browser's, for every tab, like the login. It holds the names until they log in again.
- A round whose player is known stays theirs to the end, also when it is finished logged out.
