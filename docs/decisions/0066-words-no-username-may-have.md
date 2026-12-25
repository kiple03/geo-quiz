# 0066. Words no username may have

- **Status:** Accepted. Adds to "Hiding a player" in [ADR 0014](0014-leaderboards.md).
- **Date:** 2026-12-24

## Context

Usernames are the only text a player writes that others see: on the leaderboards and on players'
pages (ADR 0060). Any 3 to 20 letters, digits, `_` and `-` were accepted.

## Decision

- **Clear cases only.** Registering refuses slurs, hate and strong sexual words, in English and
  Norwegian (`account/UsernameWords`). Mild swearing passes, and so does a word that is also a common
  name or an ordinary word: refusing a real name is worse than letting one through.
- **Our own short list**, in two parts: words refused wherever they are in a name, and words refused
  only when they stand alone, because ordinary words and places have them inside. Public lists are
  far wider and refuse a lot of innocent names.
- **Only new accounts are checked.** Everyone who has an account can still log in.
- **One answer for every refused name**, "can't be used. Please pick another", on the username field.
  The server alone has the list.
- **Bad names that get through are hidden by hand**, with `deploy/names.sh` on the server. It also
  lists the names that exist and that a new account couldn't have. Nothing is hidden by itself.

Considered: a strict check (refuses innocent names), hiding matches automatically (the same, without
anyone looking), and making a player pick a new name (a new page and a way to rename an account;
can be added if it is ever needed).

## Consequences

- **Positive:** The worst names never show, and the rest take one command.
- **Negative:** Other languages are not covered, and a list is never complete.
