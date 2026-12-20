# 0033. Hosting: one small server, Docker Compose, deploys from main

- **Status:** Accepted. Supersedes the in-memory sessions of
  [ADR 0011](0011-accounts-and-authentication.md) and the name "Geo Quiz" in
  [ADR 0031](0031-page-titles-and-meta.md). Carries out what ADRs
  [0010](0010-backend-stack.md), [0015](0015-rate-limiting.md),
  [0016](0016-account-deletion.md) and [0017](0017-email-and-password-reset.md) left for
  hosting. A login lasts 90 days without a visit, not 7
  ([ADR 0045](0045-logins-that-last.md)).
- **Date:** 2026-12-12

## Context

The game is ready to be put online for the first time. It is a personal project: about
€5 a month, one person looking after it, player data kept in the EU where possible. The
site needs a server for the backend and database, HTTPS, mail, backups, and a way to get a
merged change online without manual steps.

## Decision

### Where

- **One OVHcloud VPS-1** (EU, about €4.50 a month plus VAT, no commitment) runs
  everything with Docker Compose. Managed hosting (Render and the like) costs about six
  times as much for an app, a database and no sleeping.
- **Mail: Lettermint** (EU, SMTP, free for this volume). It doesn't rewrite links; a
  provider whose click tracking can't be turned off would see every reset link.
- **Backups: Backblaze B2, EU Central.** A US company, but it only gets encrypted files.
- **The game is now "Paper Globe"**, at `paperglobe.world`. "Geo Quiz" is a common name
  for this kind of game and says little about this one. The repository, Java packages,
  `geoquiz.*` settings and `localStorage` keys keep their names: players don't see them,
  and changing the keys would lose their settings. In ADR 0031, read "Paper Globe" for
  "Geo Quiz", also on the share image ("Paper" and "Globe" on its two lines).

### One origin, one way in

- **Caddy** serves the built frontend and forwards `/api` to the backend. It gets the
  certificate and sends `http://` to `https://` by itself.
- **Caddy runs on the server's own network**, not behind Docker's port forwarding, which
  can hide the player's address (for IPv6 in particular) and would put many players in one
  rate-limit bucket. The backend listens on `127.0.0.1` only and the database on nothing
  outside Docker, so the firewall lets in SSH and the site alone.
- **The player's address** (ADR 0015): Caddy drops an `X-Forwarded-For` the client sends
  and writes its own; Tomcat (`server.forward-headers-strategy=native`) believes it only
  from a private address. `HostedSiteTests` checks it with forged headers.
- **A page that isn't a file is the app** (`index.html`), but a missing file under
  `/assets` or `/data` is a 404, so a wrong name is noticed instead of parsed as HTML.
- **Caching**: files with a hash in their name for a year; everything else is checked on
  every visit (a 304 when unchanged), so a deploy shows at once.
- **Headers**: HSTS, `nosniff`, no framing, `Referrer-Policy: same-origin`, and a Content
  Security Policy that allows this site only. The one inline script (the theme, before the
  first paint) is allowed by its hash, worked out from the built page
  (`deploy/web/csp.mjs`), so changing it can't be forgotten.
- **Secure cookies** in the `prod` profile (`application-prod.properties`). Its secrets have
  no defaults: the backend doesn't start without them. Mail must use TLS.

### Sessions in the database

- **Spring Session JDBC**, so a deploy doesn't log everyone out. The rules of ADR 0011
  stay: the same cookie, 7 days without a visit.
- **A login starts a new session** and ends the old one, rather than changing its id:
  with stored sessions, two requests at once could otherwise lose one's changes.
- **Deleting an account also deletes its sessions' rows.** `SessionAccountFilter` would end
  them on their next request anyway, but the rows hold the username. One stored by a login at
  the same moment is deleted within the hour (`TokenCleanup`).
- **A stored session that can't be read** (after an upgrade changed a class in it) counts
  as logged out, not as an error.
- **With the database down**, every request with a session answers 503, also logging out
  (`DatabaseDownFilter`), after 5 seconds. Playing goes on, as it needs no API.

### Deploys

- **Merging to `main` deploys**, after both CI jobs pass: build the two images, push them to
  GitHub's registry under a new id for every run, start them on the server, and wait until
  they are healthy and the page loads. If not, the last version that worked starts again and
  the job fails. A cancelled job or a lost connection doesn't stop this halfway.
  `DEPLOY_ENABLED` turns it off.
- **`dev` is the branch to work on** from the first deploy: pull requests go there, and
  one from `dev` to `main` is a release.
- **A short break per deploy** is accepted. The backend restarts first, and Caddy holds
  requests to the API until it is ready (about 10 seconds), so saving a round only takes
  longer. For that it asks the backend every second whether it is ready: without it, a POST
  sent while Java starts would fail at once. Then Caddy itself restarts, and for a second or
  two nothing answers; a game being played goes on. The page waits at most 5 seconds to hear
  who is logged in, then goes on without (`AuthProvider`).
- **Migrations must leave the version before them working**, or going back wouldn't help:
  add first, remove in a later release.
- The job logs in with its own SSH key, to a user who can use Docker. That is as good as
  root, so the key is only in the `production` environment, which only `main` can use.

### Logs and backups

- **Logs without request headers** (they hold cookies and tokens). Mail links keep their
  token in the fragment (ADR 0017), which never reaches a server. All logs are kept 14
  days by journald, and not passed on to rsyslog, which would keep them longer; the
  firewall keeps no log. A failed deploy shows no log lines on GitHub, where the job's log is
  public: they can hold players' addresses or data. The database driver leaves out the rows
  PostgreSQL quotes in its errors.
- **A dump every night**, encrypted with `age` for a key that isn't on the server, sent
  with a key that can add files but not delete them. It can hide them, and hidden files are
  deleted after a day, so the bucket also locks every file for 13 days (Object Lock). Someone
  who takes over the server can neither read old backups nor destroy them. Login sessions are
  left out.
- **Backups are deleted after 15 days at most.** So a deleted account (ADR 0016) is gone
  from the site at once and from the last backup within 15 days. Restoring a backup brings
  back accounts deleted since; `docs/hosting.md` says what to do.

### Privacy page

`/privacy`, linked in the footer, names who runs the site and how to reach them, what is
stored and why, who handles it, for how long, and the player's rights (GDPR, article 13).
There is no cookie banner: the only cookies are needed for logging in.

## Consequences

- One server: when it is down, so is the site. OVHcloud's problems and ours look the same,
  and nothing watches the site from outside yet.
- The rate limits stay in memory (one backend instance) and reset on a deploy.
- Someone has to look after the server: security updates and their restarts are automatic,
  a new Ubuntu or PostgreSQL major version is not.
- The privacy page is a promise: a new provider, stored field or keeping time changes it.
- Logging out needs the database.

Not chosen: Kubernetes or several instances (nothing here needs them), a staging server
(costs as much again), building on the server (slow, and needs the memory the site uses).
