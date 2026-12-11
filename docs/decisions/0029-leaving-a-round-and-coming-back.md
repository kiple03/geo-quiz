# 0029. Leaving a round and coming back to it

- **Status:** Accepted. Adds to [ADR 0026](0026-settings-page-and-answering-time.md)'s time
  rule (what "asked" means for a player who leaves) and widens
  [ADR 0012](0012-saved-rounds.md)'s kept round to rounds still being played.
- **Date:** 2026-12-11

## Context

A round lived only in `RoundView`'s React state. A player who left the play page in the
middle of a round lost it: opening Settings (e.g. to turn speedrun on), My scores, the
home page or Log in from the header, pressing Back, or reloading. The next visit started
at question 1, with no warning. Only a finished round of a logged-out player was kept
(`game/pendingRound.ts`), while they logged in to save it.

The options were shown with mock-ups (issue #77): where the round is kept (memory, the
tab, the browser), what the clock does while the player is away (pause, keep counting,
swap the seen question), how the player finds the round again (start screen, home tile,
a header marker), what arriving back looks like (straight to the question, a "paused"
plate), and what starting another round does (one slot or one per game; a note or a
dialog).

## Decision

### The tab keeps the round being played

- The round being played is kept in this tab's `sessionStorage` after every answer and
  every "Next": config, questions, answers, phase, round id and player. It survives other
  pages, Back and a reload, and ends with the tab, so it needs no expiry and two tabs never
  share one round.
- It shares the one slot of ADR 0012 (`pendingRound.ts`, version 4, a `kind` of
  `playing` or `finished`): a round that starts replaces whatever was kept, a finished
  one is no longer kept as playing, and a logged-out player's finished round is kept as
  before.
- Its player is whoever was last logged in while playing it. A player who logs in
  mid-round takes it over, and it is saved under that login when it ends. A player whose
  session ends still has it. Someone else logged in never gets it.
- A kept round that doesn't read, or asks about a country no longer in the data, is
  dropped quietly. Missing or full storage never breaks the game.
- Who is playing must be known before a round with a player goes on: just after a reload
  the play page waits for the session ("Loading the game…") rather than decide without.

### The clock stops while the player is away

- Leaving while a question is asked notes the time: the round going off screen (another
  page) or the page going (`pagehide`: a reload, closing the tab). On return the
  question's `askedAt` moves later by the time away (`resumeRound` in the engine), so a
  round's time is still only the time its questions were on screen (ADR 0026). A page the
  browser brings back from its cache (`pageshow` with `persisted`) does the same.
- Hiding the tab or locking the phone is not leaving: the clock goes on, as before. But
  a hidden tab notes the time too, and takes the note back when shown again: a phone may
  discard a hidden tab without `pagehide`, and its reload then leaves out the time from
  hiding.
- The server's checks still hold, as `askedAt` only moves later: each question asked after
  the previous answer, each answer after its question.
- Leaving while an answer shows costs nothing, as before.
- The player saw the question while away and could look it up. That is no new cheat: a
  second tab always could, and times come from the client (ADR 0012).

### Coming back

- `/play/:modeId` with the kept round's settings (game, answer method, regions,
  territories) goes on with it at once, with no "paused" plate: same question and score,
  under a new round id. An unfinished round was never saved, so a new id can't save it
  twice; and a duplicated tab, which copies `sessionStorage`, would otherwise finish its
  copy under the same id, which the server takes as a retry of the first and drops. An
  answer that showed shows again; on the map the pin is at the country's label point
  (where the player clicked is not kept). What lives inside a mode's `Play` starts fresh:
  half-typed text, and the map's zoom, which starts on the round's area
  (`PlayProps.firstShown`) rather than where the last map was.
- The start screen with the same settings says where the round stands ("Your round is
  waiting at question 4 of 10, 2 right.", with the round's scale bar) and offers **Go on
  with the round** (the map button) and **Start a new round** (a link that drops it
  first; only for a plain click, so opening it in another tab keeps the round here). Any
  other start screen keeps "Start the round" and says what starting drops:
  "Starting drops your waiting round: Name the capital · Europe, question 4." No dialog.
- The home page pins a slip to the game's tile ("Question 4 of 10", read as "Your round
  is waiting at question 4 of 10") while it shows the round's region and setting. The
  tile then opens that round's start screen (its mode and answer method).
- No marker in the header: it is already full on a phone.

## Consequences

- Every game and answer method resumes through `RoundView` and the engine. A new mode
  gets it for free, as long as its `Play` shows feedback from its props alone (all do).
- Leaving a round is no longer a loss, so no page warns before leaving.
- A finished round keeps ADR 0012's rules: "Play again", a new round or a reload move on.
- The slot holds one round: playing a second game drops the first. One per game was
  rejected as more state and more pins for a ten-question round.
- Rounds kept before (version 3) are dropped once.
