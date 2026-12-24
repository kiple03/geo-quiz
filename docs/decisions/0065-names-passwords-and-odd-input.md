# 0065. Refused names and passwords, and checks on odd input

- **Status:** Accepted. Adds to the account rules of [ADR 0011](0011-accounts-and-authentication.md) and to
  the reset request of [ADR 0017](0017-email-and-password-reset.md).
- **Date:** 2026-12-24

## Context

A name had to follow a format and a password a length, and nothing else. Usernames are public on the
leaderboards and players' pages. The security review of December 2026 suggested a few more checks on
what a browser sends.

## Decision

- **Reserved names.** Nobody can register a name that looks like the site or the people running it
  (`account/UsernameRules`): the site's name, alone or with only a
  staff word or "team" beside it, or a word like "admin" as the whole name
  or as one of its words. "Root", "system" and "owner" are refused only as the whole name. Case, `_`, `-`, plurals, digits around a word and digits used as letters
  don't count, so "adm1n", "TheAdmins" and "Paper-Globe-2" are refused too.
- **Common passwords.** A new password (registering, changing, resetting) can't be one of the 10 000
  most common of at least 8 characters, the site's name or the account's username
  (`account/PasswordRules`). The list is a file on the server,
  `backend/src/main/resources/account/common-passwords.txt`: the first 10 000 such lines, in lower
  case and without repeats, of `xato-net-10-million-passwords-100000.txt` in
  [SecLists](https://github.com/danielmiessler/SecLists) (MIT licence). No service is asked, so no
  password leaves the server.
- **Only for new names and passwords.** A login checks neither, so nobody who has an account is
  affected.
- **Only the server checks them.** The form shows the server's answer on the field. The browser would
  need the whole list for the same check.
- **Dates.** A saved round or Fill the map game starts in 1970 or later and ends at most a day from
  now (`round/GameDates`). That is roomy, because a device's clock can be wrong.
- **Typed answers** can't hold the zero character, which PostgreSQL doesn't store.
- **A reset request only looks the account up.** Making the link and the mail is done after the
  answer (`account/BackgroundWork`), so the answer takes the same work whether or not there is an
  account.

## Consequences

- **Positive:** The easiest guesses don't open an account, and nobody can pose as the site.
- **Negative:** A few innocent names are refused ("mod2"). An error while making a reset link is only
  in the server's log, as one while sending the mail already was.
