# 0016. Account deletion: password again, all sessions end, nothing kept

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

[ADR 0011](0011-accounts-and-authentication.md) left deleting an account as a
follow-up. A player should be able to remove their account and everything saved with
it, without asking anyone.

What shapes the choices:

- **The data is small and already linked.** A `users` row owns its `rounds`, which own
  their `round_answers`, both with `ON DELETE CASCADE` (V2). Leaderboards are worked
  out from rounds when read ([ADR 0014](0014-leaderboards.md)), so nothing else stores a
  player's results.
- **A session only knows a username.** The session holds Spring's `UserDetails` with
  the name, and `RoundService` finds the account by that name. Sessions are in memory,
  one per login, and the server has no list of a user's sessions. If an account is
  deleted and someone registers the same name, another session of the deleted account
  (a second browser, a phone) would act as the new account: save rounds to it and read
  its scores.
- **An open session is not proof of the owner.** A shared or unlocked computer, or a
  stolen cookie, must not be enough to delete an account for good.
- **The frontend treats any 401 from a call that needs a login as "the session ended"**
  (`sessionExpired()`), so a wrong password must not be a 401.

## Decision

### The endpoint

`POST /api/account/delete` with `{ "password": "..." }`, for the logged-in player only.

| Answer | When                                                                     |
| ------ | ------------------------------------------------------------------------ |
| 204    | Deleted; this session has ended                                          |
| 400    | `errors.password`: "is required" or "is wrong"                           |
| 401    | Not logged in (as on every endpoint that needs a login)                  |
| 403    | No CSRF header (as on every POST)                                        |
| 429    | Too many wrong passwords for this account (shared with login, see below) |

- **POST, not `DELETE /api/account`.** The password travels in the body, and a body on
  DELETE has no defined meaning (RFC 9110): proxies and clients may drop it.
- **The password is asked again**, checked with the same `PasswordEncoder` as login: an
  open session alone can't delete. (The UI also asks for the username typed again, so a
  password filled in by a password manager can't turn one stray click into a deletion;
  the server doesn't need it.)
- **A wrong password is a 400 field error**, not a 401 (the session is still fine) and
  not a 403, so the form shows it on the password field like the other forms do.
- **An account deleted meanwhile** (e.g. from another session, between the session check
  and the password check) is answered 204 too: it is gone either way.

### Rate limit

- **Wrong passwords count as failed logins.** The check takes a token from the
  `login-account` bucket of the account's lower-cased name (10 per hour,
  [ADR 0015](0015-rate-limiting.md)) and gives it back when the password is right or the
  server couldn't check it. Otherwise the form would be a way around the login limit
  for someone holding a session. No address limit: the endpoint needs a session, and
  the account bucket bounds it.

### What is deleted

- **One `DELETE FROM users WHERE id = ?`.** The cascade removes the rounds and their
  answers in the same statement. Leaderboards no longer show the player from the next
  read.
- **Nothing is kept:** no soft delete, no grace period, no "deleted" flag. The
  username is free again at once; a new account with that name starts with no rounds.
- What stays outside the database: the in-memory rate-limit buckets keyed by the name
  (they refill and expire), and log lines. Database backups are for the hosting ADR to
  decide, with how long they are kept.

### Ending sessions

- **This session ends like a logout:** the session is invalidated, the `JSESSIONID`
  cookie removed and the CSRF token dropped (Spring's own logout handlers). The client
  then asks `GET /api/session` for a new token, as after logging out.
- **The session's principal carries the account id.** `AccountUser`, our own
  `UserDetails`, holds the id (never reused: an identity column) with the name.
  Endpoints find the player's rows by that id, never by the name, so a name taken again
  can't lead an old session to the new account.
- **Every request with a login checks that its account still exists.** A filter
  (`security/SessionAccountFilter`), placed after logout and before anything else that
  reads the login, looks the id up, with the
  name as stored (a primary-key read; the name too, so a session can't outlive a
  database whose ids started again, e.g. a dev reset). If the account is gone, it
  invalidates the session and lets the request go on as anonymous: an endpoint that
  needs a login answers 401, which the frontend shows as logged out
  (`sessionExpired()`), and `GET /api/session` answers `user: null`. So every other
  session of the deleted account ends on its next request, on any device.
- **The check fails closed.** A login of another kind than `AccountUser` (nothing makes
  one today) is ended the same way. If the database can't be reached, a request with a
  login is answered 503 (500 for another database error, as `ApiExceptionHandler` does)
  rather than let through unchecked; `GET /api/session` too, which the frontend shows as
  `unavailable` (the game still works). A visitor without a login is never checked, and
  logging out never needs the database (the filter comes after it).
- **A request that races the deletion** (e.g. a round saved from another tab after the
  check, before the insert) hits the foreign key on `rounds.user_id`; it is answered
  401 like a missing login (`AccountGoneException`), not 500. Two requests of one
  session that both end it are not an error either.
- **Not Spring Security's `SessionRegistry`.** It only knows this instance's sessions in
  memory, must be replaced when sessions move to the database (hosting), and misses an
  account removed by hand in SQL. The check by id fails closed in all those cases; it
  costs one indexed read per request from a logged-in player.

### The UI

- **An "Account" screen at `/account`.** The username in the header becomes a link to
  it, named "Ann, your account" for screen readers (starting with the visible text, so
  voice control finds it). The screen shows the username, and a "Delete account" section (password change and the
  email address go there later).
- **No dialog.** The section says what goes (the account, every saved round, the
  player's places on the leaderboards; it can't be undone; the name becomes free), then
  a password field (`autocomplete="current-password"`), a "Type your username to
  confirm" field and a "Delete my account" button. Typing is the confirmation step, so
  there is no second "Are you sure?" and no focus trap to get right. The password alone
  is not enough: a password manager may fill it in when the page loads. The username
  field comes after it, with `autocomplete="off"` and a name unlike a username field's,
  so password managers leave it empty. It ignores case and stray spaces, as login does,
  and is only checked in the browser.
- **While it runs:** the button shows "Deleting…" and is `aria-disabled`; an
  `aria-live` note (not `role="status"`, which the modes use) announces it.
- **Errors:** a wrong password or username goes on its field (the first one focused,
  `aria-invalid`, described by the message: "Password is wrong."), as in
  `CredentialsForm`; a 429 or another error shows above the form and takes the focus; a
  401 calls `sessionExpired()`, and focus goes to the login prompt that replaces the
  form.
- **After success:** the frontend forgets any kept round (`clearPendingRound()`), shows
  the player as logged out, and goes to the main menu, which shows "Your account was
  deleted." in a note that takes the focus, so screen readers read it. The note shows
  once: it is taken out of the history entry, so a reload or "Back" doesn't bring it back.
- **Kept rounds in other tabs:** a round kept for the deleted player in another tab
  (e.g. after its save got a 401) is matched by name. Registering drops a kept round
  owned by the new account's name (`dropPendingRoundOwnedBy`), so a new account never
  gets a deleted one's round; a round played logged out (no owner) is still saved.
- **Logged out** at `/account`: a link to log in that returns there
  (`authLinkState`). **API unreachable:** a note that the account can't be shown.

## Consequences

- **Positive:** A player can remove all their data themselves. A deleted account's
  sessions end everywhere on their next request, also after a deletion by hand, and
  keep working when sessions move to the database. Rows are read by id, so reusing a
  name is safe.
- **Negative:** One more database read on every request from a logged-in player.
  Deletion can't be undone, also not by an admin. Sessions of a deleted account stay in
  memory until their next request or their 7-day timeout. `AccountUser` must stay
  `Serializable` for when sessions are stored in the database. Tests can't log in with
  `@WithMockUser` any more (the filter ends a login that isn't an `AccountUser` with an
  account behind it); they use `@WithAccount`, which saves a real account.
- **Follow-up:**
  - Password reset (next): a new password should end the account's other sessions. The
    same filter can do that by also comparing a value stored per account (e.g. when the
    password last changed) with the one in the session.
  - Hosting: say how long backups keep a deleted account.
