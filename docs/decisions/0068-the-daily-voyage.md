# 0068. The Daily voyage's round, days and pictures

- **Status:** Accepted. For the voyage only, differs from [ADR 0001](0001-static-data-first.md) (static
  data), [ADR 0029](0029-leaving-a-round-and-coming-back.md) (leaving stops the clock) and
  [ADR 0012](0012-saved-rounds.md) (a round kept in the tab).
- **Date:** 2026-12-26
- **Issue:** #109

## Context

Every day has one round for everyone, ending in the country the day arrives in. What comes must not be
known before: not the route, not the questions, not the pictures. This repository is public, and so is
everything the browser loads.

## Decision

- **The voyage is a folder on the server**, outside this repository: `voyage.json` and pictures, checked when
  it is read, and read again when it changes ([docs/voyage.md](../voyage.md)). The server opens a day by its
  date, at midnight in Oslo for everyone. Without a folder the site has no voyage, and the home page
  leaves it out. The repository has a made-up week to try out (`backend/dev-voyage`).
- **The ten questions are picked when the voyage is made**, by a script that uses the game's own rules and
  real randomness, so they can't be worked out from the date: two of each game, every continent, no
  country twice, the last two typed, the last about the day's country. On Sundays all are typed.
- **Pictures** have a rate limit of their own, as a journal has many. Those of a day to come are
  refused. Today's have names that can't be guessed, which the server
  tells only once the round is done.
- **One round a day counts**, the first one finished. It is checked and scored like other rounds. A round
  started before midnight can be finished until 01:00, for the day it was started. The server goes by its own
  clock only, as the device's may be wrong.
- **The clock doesn't stop when the player leaves**, as they could look the answer up. The round is kept in
  `localStorage`, so a closed tab doesn't lose it.
- **Days in a row and days off are worked out from the saved rounds when read**, never stored. A day
  finished counts one. A stormy day (a Sunday) earns a day off, two at most. Missed days are saved if there
  are days off for all of them; otherwise the row ends and the days off are kept. A saved day doesn't count.
- **Everyone has the same journal**, from the voyage's first day. A day the player missed, or that was before
  they joined, has its stamp in pale grey, and the painting in ink lines; who missed the first
  day has the sea chart before it so too. A day missed after joining is a storm
  the first time the journal is opened, noted in the browser.
- **Without yesterday** (new, or back after missed days) the crew isn't seen before the round, only mist: they
  never stood in yesterday's country. After it they come out of the mist on the last part of the way.
- **Between two countries can lie mist** (a day's `veil`): the crew rides into it, is gone for a moment and comes
  out in the next country, so the paintings need not meet. It is a picture of the day it leads to, refused like
  the others before it. A missed day's ink lines have it drawn in.
- **At night** only the painting keeps its colours. The page is dark, with a lantern behind the leaderboard's figures;
  slips, ribbon and journal stay paper, a little dimmed.
- **Logged out** one can play: the server answers with the arrival and saves nothing. The browser keeps the
  round for the day, so it is saved if they log in before the next.
- Answers count for the player's globe. The rounds are not in My scores, nor on the other leaderboards.

Rejected: a journal that starts on the player's own first day (Marius: it should start the same as anyone
else's); the route and pictures in this repository, or picked from the date in the browser (both can be
looked up); a stored streak (it can go out of step with the rounds); stopping the clock.

## Consequences

- **Positive:** The next day opens by itself, and new days are added without a release.
- **Negative:** Who reads the browser's traffic sees the day's questions, and so its country, before
  answering, as in every game here (ADR 0012). The home page asks the server for the voyage. Someone has to
  add days: the server warns in its log when fewer than 30 are left, and by a Better Stack heartbeat (ADR 0035), which
  mails the owner. The server fetches the days from a private repository with a read-only key.
