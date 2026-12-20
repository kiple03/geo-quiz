# 0045. Logins that last: 90 days without a visit, also after closing the browser

- **Status:** Accepted. Supersedes the 7 days of
  [ADR 0011](0011-accounts-and-authentication.md) and [ADR 0033](0033-hosting.md).
- **Date:** 2026-12-20

## Context

Players had to log in again every time they opened their browser (issue #126). The server kept
a login for 7 days without use, but its cookie had no `Max-Age`, so browsers dropped it when
they closed.

Tried over real HTTP with the settings below:

- Spring Session's cookie takes `server.servlet.session.cookie.max-age`, and stays `HttpOnly`,
  `Secure` and `SameSite=Lax`.
- It is only sent when a login starts a session, not on later visits. A cookie of 90 days would
  therefore end 90 days after the login, also for someone who plays every day.
- Each session row holds its own time limit, so a new setting doesn't change old rows.

## Decision

- **The server ends a login after 90 days without a visit** (`server.servlet.session.timeout`).
  Every visit starts the 90 days again: the page asks who is logged in when it opens.
- **The cookie lasts 400 days**, about the longest browsers allow, so the server decides.
- **No "remember me" box, and no new cookie.** On a shared computer, use Log out.
- **No maximum age.** A login that is used at least every 90 days goes on for as long as the
  cookie.
- Log out, a new password and deleting the account end logins as before (ADRs
  [0016](0016-account-deletion.md), [0017](0017-email-and-password-reset.md)).
- The `XSRF-TOKEN` cookie still ends with the browser: the first request of a visit sets a new
  one.
- The privacy page says 90 days, and that a new password logs out every other device.

## Considered

- **Sending the cookie again on every visit.** A login would then never end for someone who
  keeps playing. But an answer that is late could put the old cookie back just after a password
  change had set a new one, and log the player out. `SessionAccountFilter` already leaves the
  cookie alone for that reason.
- **A maximum age on the server**, e.g. a year. It would end a stolen login some day, but the
  thief has had months by then. A new password ends it at once.

## Consequences

- Someone who plays every day logs in again about every 13 months.
- **A stolen cookie works for longer:** for as long as it is used, up to now as well, but also
  after 7 quiet days. It can't be read by a script or sent without HTTPS, and it isn't enough to
  change the password or the address, or to delete the account: these ask for the password.
- A login left open on a shared computer now outlasts the browser.
- **More rows in `spring_session`.** A login takes about 1 kB and leaves after 90 days instead of 7. Somebody logging in without pause from one address is held to 120 an hour
  ([ADR 0015](0015-rate-limiting.md)), so about 260,000 rows, some hundreds of MB, where it was
  20,000. The server has room for that, and the rows aren't in the backups.
- **An update of Spring Security** can make stored logins unreadable. Those players are logged out
  (ADR 0033), which now concerns more of them.
- Logins from before this change keep their old cookie and 7 days: those players log in once more.
