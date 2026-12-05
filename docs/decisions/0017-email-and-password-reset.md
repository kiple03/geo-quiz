# 0017. Email and password reset: confirmed addresses, one-time links, sessions end

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

[ADR 0011](0011-accounts-and-authentication.md) stored no email address and left password
reset for later: a forgotten password loses the account. That PR was to add an optional
`email` column. [ADR 0015](0015-rate-limiting.md) asked for a reset limit per address and
per account, so the feature can't be used to send mail in bulk.
[ADR 0016](0016-account-deletion.md) asked that a new password end the account's other
sessions, through the same filter that ends a deleted account's sessions.

What shapes the choices:

- **Email stays optional.** Playing needs no account, and an account needs no email. An
  address is personal data; it is only stored for reset and never shown to others.
- **A reset link is a password.** Whoever holds it can take the account, so it must be
  hard to guess, short-lived, single-use, never stored in the clear, and only sent to an
  address the owner proved they read. A typo in an unconfirmed address would otherwise
  send someone else the keys.
- **The reset form must not tell whether an account or address exists**, by its answer
  or by how long it takes, and must not let anyone send mail to an address in a loop.
- **An open session is not proof of the owner** (ADR 0016): changing the address that
  resets the password, or the password itself, asks for the current password.
- **One origin, no secrets in links that end up in logs.** The hosting step turns on the
  proxy's access log (ADR 0015 follow-up), which records paths and query strings.

## Decision

### The email address

- **Optional, set on the account screen, confirmed before use.** Adding or changing it
  asks for the current password and sends a confirmation link to the new address. Until
  that link is used, the account keeps its old address (or none), and reset mail only
  ever goes to a confirmed one.
- **`users.email` holds only a confirmed address.** The address waiting for
  confirmation lives with its token (below). Stored as typed (trimmed), compared
  ignoring case. The format is the browser's own rule for `<input type="email">`, with a
  dot in the domain, ASCII only, at most 254 characters (`account/EmailAddress`, mirrored
  in `auth/rules.ts`). ASCII keeps line breaks out of mail headers, and makes Java's and
  PostgreSQL's lower-casing agree, so the mail limits' keys match the unique index.
  Addresses with non-ASCII letters (rare) can't be used.
- **One account per confirmed address:** a unique index on `lower(email)`. The check
  happens when the link is used, not when the address is entered, so entering an address
  never tells whether another account has it; only the mailbox's owner can learn that,
  by clicking the link (409). So a reset by address finds at most one account.
- **Removing it** also asks for the password, and takes effect at once, on its own
  endpoint, so a request that leaves out the address by mistake never removes it. The
  same call cancels an address that is still waiting for its link.
- **Notices.** When the confirmed address changes or is removed, the old address gets a
  short notice, which shows a new address masked (`n…@example.org`): the old mailbox
  may be why the address changed. When the password changes (by reset or on the
  account screen), the
  confirmed address gets one. They follow an action already guarded by the password
  or a reset link, and the password-change and confirmation limits cap how many one
  account can trigger.

### Tokens

- **32 random bytes from `SecureRandom`, base64url in the link.** Only the SHA-256 hash
  is stored, so a database leak gives no usable links. A plain hash (not bcrypt) is
  enough: the token has 256 bits of entropy, unlike a password.
- **Table `account_tokens`:** `user_id` (cascade on account deletion), `purpose`
  (`reset-password` or `confirm-email`), `token_hash` (unique), `email` (the address to
  confirm; null for a reset), `created_at`, `expires_at`, and an `id` as the key.
- **How many live links.** Up to three reset links per account: a new request
  replaces the oldest, so a reset asked for by someone else (usernames are public on the
  leaderboards) doesn't kill the link the owner is about to open. One confirmation link
  per account (a unique index on `user_id` for that purpose): a new address replaces the
  one waiting. (Migration V6; V5 had one link per account and purpose.)
- **Lifetimes:** 30 minutes for a reset, 24 hours for a confirmation.
- **Single use.** Using a token deletes it in the same transaction as the change, with
  a `DELETE ... WHERE token_hash = ? AND expires_at > now() RETURNING ...`; two requests
  with one token can't both succeed. A new password also deletes the account's reset
  token and any confirmation link waiting (whoever knew the old password may have asked
  for one to their own address), and confirming a new address deletes the reset token
  (a link sent to the old address must not outlive the change). Expired rows are
  deleted by a scheduled task (hourly).
- **Lock order.** A transaction that changes both the account and its tokens locks the
  `users` row first (`SELECT ... FOR UPDATE`), then the tokens; a link finds its account
  first with a plain read. One order everywhere, so two such transactions never
  deadlock.
- **In the URL fragment:** `https://<site>/reset-password#token=...` and
  `/confirm-email#token=...`. Browsers never send the fragment to a server, so the token
  stays out of access logs and `Referer` headers. The page removes it from the address
  bar at once (history replace).
- **Used only by a button press (POST), never on load.** Mail scanners that open links,
  and browsers that prefetch them, can't use up or confirm a link.

### Password reset

1. **Request:** `POST /api/auth/password-reset` with `{ "account": "..." }`, a username
   or a confirmed email address (it contains `@`, which no username can). The answer is
   always 202 with no body, whether or not an account matched, had a confirmed address,
   or hit its mail limit. The answer never waits for the mail server, which is the slow
   part: a slow or failing one only shows in the log. What is left is one small
   database write (the token) when a mail goes out, too small to time over the network
   with 10 requests an hour.
2. **Mail:** plain text. It names the account, gives the link and its lifetime, and says
   to ignore the mail if the reset wasn't asked for: the password stays as it is.
3. **New password:** `POST /api/auth/password-reset/confirm` with `{ "token": "...",
"password": "..." }`. The password follows the account rules (ADR 0011) and is
   checked before the token is used, so a too-short password doesn't waste the link. A
   missing, expired or used token is one 400 ("This link has expired or was already
   used"), with no hint which. Success answers 200 `{ "username": "..." }`.
4. **It does not log in.** The page goes to the login screen with the username filled
   in and a note ("Password changed. Log in with your new password."). Logging in right
   away would let someone who sends a player a link for their own account log that
   player into it (login CSRF); and the login screen is where password managers save
   the new password.
5. **It ends every session of the account** (below), clears the account's failed-login
   bucket (ADR 0015's lockout: an owner locked out by someone else's guesses can get back
   in), and sends the "password changed" notice.

Accounts without a confirmed address can't be reset. The "Forgot your password?" screen
says so, and the account screen says it next to an empty address.

### Changing the password while logged in

`POST /api/account/password` with `{ "currentPassword", "newPassword" }`: 204. A wrong
current password is a 400 field error and counts as a failed login of the account, as
deletion does (ADR 0016). It ends the account's other sessions; this one stays logged in
with a new session id and CSRF token. Same notice (saying every _other_ device was
logged out) and token deletion as a reset. It applies only if the session's password
version is still the account's: of two changes sent at once from one session, the second
fails (401) instead of setting a password checked against an old one. Each change sends
a mail, so changes have their own limit per account.

### Ending other sessions

- **`users.password_version`**, an integer that starts at 0 and goes up by one with
  every new password (reset or change). A counter, not a timestamp: no clock or
  precision questions.
- **`AccountUser` carries the version it logged in with** (`serialVersionUID` 2).
  `SessionAccountFilter` checks id, name and version in its one indexed read; a session
  with an older version ends like a deleted account's (ADR 0016): its next request goes
  on as anonymous, and the frontend shows the player as logged out. It still fails
  closed (503) when the database is down.
- **The session that changed the password** stores an `AccountUser` with the new
  version, through `SessionLogin` (new session id, new CSRF token). The session id
  changes but the session doesn't, so a request of it that read the old login before
  the change must not end it: before ending a session, `SessionAccountFilter` checks
  whether it now holds another, valid login, and if so ends only that request's login.
  The notice is sent before the session is updated, so it goes out either way.
- **Every new link is made with the account row locked**, which also reads the address
  to send to. A confirmation is refused (401) if the session's password version is no
  longer the account's: a link must not outlive the password it was asked for with.
- **The new password is hashed before the transaction**, so the row lock and the
  database connection aren't held while it is hashed.
- Changing or removing the email address does not end sessions.

### Endpoints

| Endpoint                                | Login | Success                                       | Errors                                    |
| --------------------------------------- | ----- | --------------------------------------------- | ----------------------------------------- |
| `POST /api/auth/password-reset`         | no    | 202                                           | 400 invalid, 429 address limit            |
| `POST /api/auth/password-reset/confirm` | no    | 200 `{ "username" }`                          | 400 token or password, 429                |
| `POST /api/auth/confirm-email`          | no    | 200 `{ "email" }`                             | 400 token, 409 address on another account |
| `GET /api/account`                      | yes   | 200 `{ "username", "email", "pendingEmail" }` | 401                                       |
| `POST /api/account/email`               | yes   | 202 link sent                                 | 400 address or password, 429              |
| `POST /api/account/email/remove`        | yes   | 204 removed (and a waiting one cancelled)     | 400 password, 429                         |
| `POST /api/account/password`            | yes   | 204                                           | 400 password, 429                         |

- `email` and `pendingEmail` are null when there is none. The three public endpoints go
  in `SecurityConfig`'s list; all need the CSRF header like every POST.
- Confirming an address doesn't need a login: the link may be opened on another device.
  It answers with the address, never the account's name.

### Rate limits

| Limit                  | Endpoint                                      | Key                   | What takes a token           | Capacity, refilled over |
| ---------------------- | --------------------------------------------- | --------------------- | ---------------------------- | ----------------------- |
| Reset address          | `POST /api/auth/password-reset`               | client address        | every request                | 10 per hour             |
| Reset mail             | `POST /api/auth/password-reset`               | client host + account | every reset mail             | 2 per hour              |
| Reset mail account     | `POST /api/auth/password-reset`               | username, lower-cased | every reset mail             | 10 per hour             |
| Confirmation mail      | `POST /api/account/email`                     | username, lower-cased | every confirmation mail      | 3 per hour              |
| Confirmation recipient | `POST /api/account/email`                     | address, lower-cased  | every confirmation mail      | 10 per day              |
| Password changes       | `POST /api/account/password`                  | username, lower-cased | every change                 | 5 per hour              |
| Password checks        | `POST /api/account/password`, `/email...`     | username, lower-cased | every check, right or wrong  | 20 per hour             |
| Auth address (0015)    | `.../password-reset/confirm`, `confirm-email` | client address        | every attempt                | 20 per 10 minutes       |
| Login account (0015)   | `POST /api/account/password`, `/email...`     | username, lower-cased | every wrong current password | 10 per hour             |

- **A reset request refused by a reset mail limit still answers 202** and sends
  nothing: a visible refusal would tell that the account exists. Only the address limit
  answers 429, which says nothing about the account.
- **Reset mail is limited per requester and account**, so whoever asks for resets of
  someone else's account uses up their own bucket, not the owner's. It is below the
  three live links, so one requester can't push out the owner's link. The looser limit
  per account holds all requesters together; a confirmed address belongs to one
  account, so it also caps the reset mail one mailbox gets.
- **The confirmation limits are separate from the reset limit.** On the account screen a
  refusal is a visible 429 (the player is asking for their own mail); if reset requests
  took from the same bucket, that 429 would tell a player that someone had asked for
  resets to an address, and so that an account has it.
- **The confirmation limit per account is visible** (429), and no one else can use it
  up. It is stricter than a limit per account and address would be.
- **The recipient limit refuses silently** (202, no link, no mail). It stops logged-in
  scripts from using "add an email address" to send confirmation mail to someone else's
  mailbox, from any number of accounts. A visible refusal would let others block an
  owner from adding their own address, and tell them that others had asked for it. The
  cost: past it, an owner sees "sent" and gets no mail until the next day.
- **Password checks** on the account screen each cost a hash, so every check takes a
  token, right or wrong, before the hash; the failed-login bucket only counts wrong ones.
- **The confirm endpoints** share the login and registration address bucket: they are
  public, cost a hash or a write, and a real player uses them once.
- Numbers in `geoquiz.rate-limits.*` as before; tests raise them.

### Sending mail

- **`spring-boot-starter-mail`** (`JavaMailSender`, SMTP), behind our own `mail/Mailer`
  that writes the texts and sends on a small background executor. Tests replace it with
  one that records the mail; one test sends through a real Mailpit container
  (Testcontainers) and reads it back from Mailpit's API.
- **Settings from the environment** in production: `SPRING_MAIL_HOST`, `_PORT`,
  `_USERNAME`, `_PASSWORD`, plus `geoquiz.mail.from` and `geoquiz.mail.site-url`, the
  base of every link. The defaults point to Mailpit and `http://localhost:5173`.
- **TLS required in production:** `spring.mail.properties.mail.smtp.starttls.enable`
  and `.required` set to true (port 587), so the SMTP password and the links never
  cross the network in plain text. Mailpit in dev has none.
- **Links are never built from the request's `Host` header**, which a client can set: a
  reset mail with a link to someone else's site would hand them the token.
- **Dev: Mailpit in `compose.yaml`**, SMTP on `127.0.0.1:1025`, its web inbox on
  `http://localhost:8025`. `./mvnw spring-boot:run` starts it with the database.

### Storage

A Flyway migration adds `users.email` (nullable, with its unique index on `lower(email)`)
and `users.password_version` (not null, default 0), and creates `account_tokens`.
Deleting an account deletes its tokens (cascade); ADR 0016's "nothing is kept" now
includes the address.

### The UI

- **Login screen:** a "Forgot your password?" link to `/forgot-password`.
- **`/forgot-password`:** one field, "Username or email address", and "Send reset
  link". Afterwards, whatever the server found: "If that account has a confirmed email
  address, we sent a link to it. It works for 30 minutes." It says up front that only
  accounts with a confirmed address can be reset.
- **`/reset-password#token=...`:** a new-password field (`autocomplete="new-password"`,
  the registration hint and check) and "Set new password". Success goes to `/login`
  with the username filled in and the note. A bad link says so, with a link to ask for a
  new one.
- **`/confirm-email#token=...`:** a short text and a "Confirm email address" button
  (the page can't name the address before the token is used). Success shows the
  address that is now the account's; a 409 says it is already on another account.
- **Account screen** (ADR 0016's sections): "Email address" shows the confirmed address
  or "None: without one, a forgotten password can't be reset", and a waiting one ("We
  sent a link to ...; it works for 24 hours"). A form with the address and the current
  password sends the link; "Remove" (or "Cancel the waiting address", when only a
  waiting one exists) asks for the password, and its note takes the focus. "Change
  password" has the current and the new password, and says that other devices get
  logged out.
- Errors, focus and `aria-live` notes work as in `CredentialsForm` and the delete form;
  a 401 from an account call calls `sessionExpired()`.
- **`data/`:** all these calls go in a new `AccountApi` (`data/account.ts`,
  `useAccountApi()`, `renderApp(path, { account })`), like `RoundsApi`; none changes who
  is logged in, so `AuthApi` stays as it is. `apiFetch` accepts a 202 with no body.
- The forms share `auth/AccountForm` (fields, one button, errors and focus as in
  `CredentialsForm`). The link pages read the token from the fragment once and take it
  out of the address bar (`screens/linkToken.ts`); after a reload the page says the link
  isn't complete.

## Consequences

- **Positive:** A player with a confirmed address can get back into their account,
  also when someone else's guesses have locked its logins. Changing the password ends
  every other session, everywhere, through the check that already runs. Reset links are
  useless from a database dump or a log. The reset form tells nothing about which
  accounts or addresses exist, and can't be used to flood a mailbox.
- **Negative:** The backend now needs an SMTP server, in dev (Mailpit, in Docker) and in
  production (a mail provider, with SPF, DKIM and DMARC on the domain so mail isn't
  marked as spam). We store email addresses, personal data, so the hosting step needs a
  privacy note. Accounts without an address still lose access with their password. Mail
  is sent in the background: a failed send is only in the log, and the player sees
  "sent", as do refusals by the silent mail limits. Two more pages reached only from
  mail, and six more limits.
- **Follow-up:**
  - Hosting: a transactional mail provider and its DNS records; the mail settings
    (with STARTTLS required) and `geoquiz.mail.site-url` from the environment; a
    `Referrer-Policy` header; the
    privacy note (what is stored, how long backups keep it).
  - If mail delivery fails often, a retry queue in the database instead of fire and
    forget.
