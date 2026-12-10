# 0026. A settings page; a round's time stops while an answer shows

- **Status:** Accepted. Supersedes one line of [ADR 0020](0020-day-theme-by-default.md)
  (the theme setting "in the footer of every page") and the time rule of
  [ADRs 0012](0012-saved-rounds.md) and [0014](0014-leaderboards.md) (a round's time is
  `finishedAt - startedAt`).
- **Date:** 2026-12-10

## Context

The theme and animation settings sat in the footer of every page
([ADRs 0018](0018-design-system-atlas-page.md) and 0020), which left no room for more.
Issue #69 adds a third, speedrun: after a right answer the round moves on by itself after
about a second, as it did before every answer waited for "Next". That raised a question
about the scores. A round's time was the wall clock from start to end, so it included the
time spent looking at answers. Speedrun rounds would always be faster, so either every
player who cares about the boards must turn speedrun on, or speedrun needs boards of its
own (a new board dimension, like the answer method in ADR 0022). And a player who studies
the map after an answer, which the "Next" button was added for, pays for it in time.

## Decision

### The settings page

- `/settings` (`screens/SettingsScreen`), linked from the header for everyone, logged in or
  not, and also when the API can't be reached: the settings are kept in this browser. The
  link is a small compass rose after Leaderboard, named "Settings" for screen readers, so
  the header stays one line on a phone.
- The page is the atlas's **key**: one box with a double frame, "Key" lettered into its
  top edge, and an entry per setting with a small sample beside it, as a legend shows a
  symbol beside its meaning (`screens/settings/KeySamples`): a map swatch by day, night or
  both; a pin that drops and a border that inks in (still with animations off); the
  round's scale bar moving on after each answer, by itself or after "Next". The samples
  are the page's motif and hidden from screen readers; each entry says the same in words.
- A choice applies as it is picked; there is no save button. Each setting is a
  `settings/storedChoice` (localStorage, kept for the visit where storage is blocked,
  followed in other tabs): theme and animations as before (same keys), speedrun under
  `geoquiz.speedrun`, off by default. Animations' "Device setting" became "Like my
  device", as the theme already said.
- The footer keeps a colophon instead: the map, country data (ODbL, which asks for
  attribution) and flag sources.

### Speedrun

Speedrun sets `RoundConfig.autoAdvanceMs` to 1000 in `GameScreen`. It is the player's
setting, not the URL's, so a shared round link doesn't carry it. A wrong answer always
waits for "Next".

### A round's time is how long its questions were asked

Each answer records when its question was shown (`askedAt`, also sent with a saved
round). A round's time is the sum of `answeredAt - askedAt` over its answers: the time
from each question showing to its answer. The time an answer shows, until "Next" or
speedrun moves on, doesn't count.

- The frontend works it out for the results (`RoundResult.durationMs`, `answeringTime`);
  the server works it out again from the answers when saving, stores it in
  `rounds.duration_ms`, and returns it as `durationMs`. Bests, "New best", boards and the
  floor of 0.5 s per question all use it; `startedAt` and `finishedAt` stay as the round's
  wall-clock span.
- The server checks that each question was asked after the previous answer (the first
  after the start) and answered after it was asked.
- Speedrun rounds and normal ones share the boards and bests: speedrun only saves the
  player a click.
- Rounds saved before keep the time they were ranked by (`finished_at - started_at`);
  their answers get `asked_at` from the answer before (migration V8). Nothing was hosted
  yet, so no real boards change.

## Consequences

- One board per mode, method and region, as before; speedrun adds no board dimension.
- Looking at the map after an answer is free, so "Next" is no longer a cost.
- Times shown everywhere are a little shorter than the wall clock of a round.
- Times still come from the client's clock (ADR 0012); a player who fakes them could fake
  `askedAt` too, as they could fake the start before.
- The settings page has room for more settings (backlog item 9's spelling help, backlog
  item 10's small countries if they become a preference rather than a round setting).
