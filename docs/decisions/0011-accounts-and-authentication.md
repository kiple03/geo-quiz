# 0011. Accounts and authentication: session cookies, usernames, anonymous play

- **Status:** Accepted. `GET /api/session` is no longer always 200: with a login, it
  answers 503 while the database is down ([ADR 0016](0016-account-deletion.md)).
  "No email address" is superseded: an account can have a confirmed one, for password
  reset ([ADR 0017](0017-email-and-password-reset.md)). A login lasts 90 days without a
  visit, not 7, and outlasts the browser ([ADR 0044](0044-logins-that-last.md)).
- **Date:** 2026-12-02

## Context

Phase 4 adds saved scores and leaderboards, which need user accounts
([ADR 0010](0010-backend-stack.md) left auth to this ADR). The first accounts PR adds
the database and the `users` table, and lets a player register, log in and log out.

What shapes the choices:

- **One origin.** The browser only talks to the frontend's origin; Vite proxies `/api`
  to the backend in dev, and production should do the same (ADR 0010). Cookies work as
  on any single site, with no CORS.
- **Playing must stay anonymous.** The game works on static files alone
  ([ADR 0001](0001-static-data-first.md)); an account only adds features on top.
- **Small scope.** No email is sent and there is no password reset yet. Production
  hosting (and HTTPS) comes in a later PR.

## Decision

### Sessions, not tokens

- **A server-side session, identified by an HttpOnly cookie.** Spring Security keeps
  the logged-in user in the servlet `HttpSession`. JavaScript never sees the session id,
  so an XSS bug can't steal it, and logging out ends the session on the server.
- **Not JWTs or other tokens.** Tokens kept in `localStorage` can be read by any script
  on the page, and can't be revoked before they expire without a server-side list,
  which is a session again. They help when several origins or non-browser clients call
  the API; we have one origin and one client.
- **Cookie:** `HttpOnly`, `SameSite=Lax`, `Path=/`. `Secure` is set outside dev (plain
  `http://localhost` in dev); the hosting PR serves the site over HTTPS only.
- **7-day idle timeout.** The default 30 minutes would log players out between quiz
  sessions. No separate "remember me".
- **Sessions are kept in memory** for now, so restarting the backend logs everyone
  out. Fine for dev; the hosting PR decides whether to store them in the database
  (Spring Session JDBC).
- **Logging in changes the session id** (protection against session fixation).

### CSRF protection

- **Spring Security's CSRF protection, in its SPA mode (`csrf.spa()`).** The server
  puts the token in a readable `XSRF-TOKEN` cookie; the frontend sends it back in an
  `X-XSRF-TOKEN` header on every state-changing request (POST, PUT, DELETE). Another
  site can make the browser send our cookies, but can't read our cookie to forge the
  header. `GET /api/session` makes sure the token cookie is set.
- `SameSite=Lax` blocks most cross-site requests too, but not all (e.g. from a sibling
  subdomain), so it is a second layer, not the protection.

### Passwords

- **Hashed with Spring's `DelegatingPasswordEncoder`, bcrypt today.** Hashes are stored
  with their algorithm (`{bcrypt}$2a$...`), so a later move to Argon2 re-hashes on the
  next login, without a reset.
- **At least 8 characters and at most 72 bytes (UTF-8), no other rules.** bcrypt only
  uses the first 72 bytes, so longer passwords are rejected rather than cut off silently
  (72 ASCII characters, fewer with accents or other scripts). No required character
  classes or expiry (as NIST SP 800-63B recommends): they push people to weaker,
  predictable passwords.

### Usernames, no email

- **Usernames: 3 to 20 characters, letters A–Z, digits, `_` and `-`.** Shown and
  stored as typed, but unique regardless of case (a unique index on `lower(username)`),
  so "Marius" and "marius" can't both exist, and login ignores case. Usernames are
  public: leaderboards will show them.
- **No email address for now.** Nothing sends email and there is no password reset, so
  storing addresses would only hold personal data we don't use. A lost password means a
  lost account until reset arrives; that PR adds an optional `email` column.

### Playing stays anonymous

- Every game route and the static data stay public. Only account features (and later
  saving scores) need a login.
- The frontend asks `GET /api/session` once at startup. If the API can't be reached,
  it treats the player as logged out and hides the account links; the game is not
  affected.

### API

All under `/api` (ADR 0010). Errors are `ProblemDetail` (RFC 9457) JSON, with field
errors on 400. Any endpoint can also answer 503 when the database is unreachable (try
again later) and 500 for a bug; a login that fails that way is never reported as wrong
credentials.

| Endpoint                  | Success                                         | Errors                             |
| ------------------------- | ----------------------------------------------- | ---------------------------------- |
| `GET /api/session`        | 200 `{ "user": { "username": "..." } \| null }` | none                               |
| `POST /api/auth/register` | 201 `{ "username": "..." }`, logged in          | 400 invalid, 409 username taken    |
| `POST /api/auth/login`    | 200 `{ "username": "..." }`                     | 400 invalid, 401 wrong credentials |
| `POST /api/auth/logout`   | 204                                             | none                               |

- `GET /api/session` always answers 200, so an anonymous visitor doesn't get a 401 (and
  a console error) on every page load.
- Login answers the same 401 ("Wrong username or password") for an unknown username
  and a wrong password. Registration does reveal whether a name is taken; that is
  unavoidable for public usernames.
- Any endpoint that needs a login answers 401 JSON, never a redirect to a login page.
  Spring's form login and HTTP Basic are turned off; the frontend owns the login screen.
- Endpoints are denied by default; the public ones are listed in one place
  (`security/SecurityConfig`).

### Storage

- **Table `users`:** `id` (identity), `username`, `password_hash`, `created_at`.
  Created by a Flyway migration (ADR 0010).
- **Spring Data JDBC, not JPA.** Flyway owns the schema and the tables are simple;
  Spring Data JDBC maps rows to records without JPA's lazy loading, dirty checking and
  generated schema.
- **Dev database:** Postgres 18 in `backend/compose.yaml`, started by
  `spring-boot-docker-compose` on `./mvnw spring-boot:run`. Tests use Testcontainers on
  the same image. Both need Docker running. Postgres 18 rather than the newer 19: it is
  supported until 2030, and Flyway and Testcontainers have been tested against it longer.

## Consequences

- **Positive:** No auth secrets in JavaScript. One cookie and one header cover the
  whole API, and the same setup works in production behind one origin. Anonymous play
  is unchanged, and keeps working when the backend is down.
- **Negative:** Docker is now needed to run the backend and its tests. Sessions in
  memory are lost on restart, and each one is kept for up to 7 days: with no rate limit,
  a script that registers accounts in a loop fills the memory with sessions. Anonymous
  visitors get no session (the CSRF token is a cookie), so only logins and
  registrations create them. No password reset: a forgotten password loses the account.
  Every state-changing request needs the CSRF header, which `frontend/src/data/` adds.
- **Follow-up:**
  - Hosting PR: HTTPS only, `Secure` cookies, forwarded headers from the proxy, and
    sessions that survive restarts.
  - Rate limiting for registration and login (also against password guessing), before
    the site goes online: it is what keeps the session memory bounded.
  - Email and password reset; deleting an account.
