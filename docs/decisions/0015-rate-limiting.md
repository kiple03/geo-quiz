# 0015. Rate limiting: token buckets in memory, per address and per account

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

[ADR 0011](0011-accounts-and-authentication.md) left rate limiting for login and
registration to a later step, to be done before the site goes online. Two risks:

- **Password guessing.** Nothing stops a script from trying passwords against a
  username as fast as the server answers. Usernames are public (leaderboards show them),
  and passwords only need 8 characters.
- **Sessions in memory.** Every registration and every successful login creates a
  session, kept for up to 7 days of inactivity. A script that registers or logs in
  in a loop fills the backend's memory.

[ADR 0014](0014-leaderboards.md) also left a limit for the public leaderboard endpoint,
whose query reads every saved round of a mode, to this step.

What shapes the choices:

- **One backend instance** for now. Hosting (next steps) is likely one VPS with a
  reverse proxy (Caddy) in front of the backend.
- **Real players must not notice.** A family behind one home router shares an address;
  a player who mistypes a password a few times must still get in.
- **A proxy changes who the client is.** Behind a reverse proxy every request comes from
  the proxy's address, and the player's address is only in `X-Forwarded-For`, a header
  that any client can also send itself.

## Decision

### What is limited

Token buckets: a bucket holds up to _capacity_ tokens and refills gradually, so the
capacity is a burst and the refill rate is the sustained limit. A request that finds the
bucket empty is refused.

| Limit         | Endpoint                            | Key                   | What takes a token    | Capacity, refilled over |
| ------------- | ----------------------------------- | --------------------- | --------------------- | ----------------------- |
| Auth address  | `POST /api/auth/login`, `/register` | client address        | every attempt         | 20 per 10 minutes       |
| Login account | `POST /api/auth/login`              | username, lower-cased | every failed attempt  | 10 per hour             |
| Registration  | `POST /api/auth/register`           | client address        | every account created | 5 per hour              |
| Leaderboards  | `GET /api/leaderboards/{mode}`      | client address        | every request         | 60 per minute           |
| Saving rounds | `POST /api/rounds`                  | the logged-in account | every new round saved | 120 per hour            |

- **Login, two keys.** The address limit stops one machine from guessing quickly and
  from piling up sessions with a valid password; it is shared with registration (below).
  The account limit stops many machines from guessing one account's password together:
  at most about 240 wrong guesses a day. It counts unknown usernames too, so a refusal
  never tells whether an account exists.
  A username outside the account rules (ADR 0011) gets the wrong-credentials 401 at once,
  with no lookup and no account token: no account can have it. This matters for the
  key, not only for speed: the database matches usernames ignoring case with
  PostgreSQL's `lower()`, which folds some non-ASCII letters to ASCII ones (`İ` to `i`),
  while the key is lower-cased in Java. Without the check, each such spelling of a name
  would reach the same account with a bucket of its own.
- **Only failures count per account.** A player who logs in successfully gives the token
  back, and so does one the server couldn't check (any server error, e.g. the database
  is down): neither is a guess. A login the server couldn't check, or one the account
  limit refused, gives the address token back too, so an owner retrying while locked out
  doesn't use up their household's budget. Every refusal comes before the password is
  checked, so it costs no bcrypt time.
- **The price: lockout.** Someone who keeps failing logins for a username keeps its owner
  out, even with the right password, for as long as they keep going: 10 failures, then
  one every 6 minutes. One address's 120 attempts an hour can hold about 12 accounts at
  once (about 190 for someone switching through an IPv6 /48, more with several), and
  leaderboards show which names exist. We accept that for a quiz: the owner
  loses logging in, not their rounds or their place, and the attacker gains nothing but
  the nuisance. If it happens, hiding the attacker's addresses or keying failures on
  username and address together are the options (a new ADR).
- **Registration, two limits.** Every attempt takes a token from the address limit it
  shares with login: registration says whether a name is taken (ADR 0011), and this keeps
  a script from checking names, including those of players on no leaderboard, faster
  than it could guess passwords. Then a taken username is answered (409), and only then
  does the registration limit count the account about to be created, so a taken name is
  a 409 even when no more accounts may be created. A registration that fails after
  taking that token gives it back, and an error that kept the server from answering
  gives the address token back too. Invalid input is refused before any limit.
- **Leaderboards:** 60 a minute is far above someone clicking through region chips, and
  keeps a script from making the database run board queries all the time.
- **Saving rounds:** a logged-in script could fill the database with rounds. A real
  player saves at most a round every 30 seconds or so; 120 an hour leaves room. A round
  already saved is answered (200) before the limit, so a retry after a lost answer works
  even with no tokens left; a round the server rejects (400) gives its token back.
- **Not limited:** `GET /api/session`, logout, and reading one's own rounds. They are
  cheap, create nothing, or need a login that is already limited. The game itself never
  calls the API.
- The numbers are configuration properties (`geoquiz.rate-limits.*`) with these
  defaults, so they can be tuned without a code change. Tests of other features raise
  them, since every test request comes from the same address.

### The client address

- **The connection's address (`request.getRemoteAddr()`), never a header we read
  ourselves.** The limiter does not look at `X-Forwarded-For`: a client could send any
  value there and get a fresh bucket each time.
- **IPv6 addresses are grouped by /64, and by /48 with a looser limit.** One home or
  phone usually gets a whole /64, so a single address would be trivial to change. But
  some providers give a home a /56 or a /48, and tunnel brokers hand out /48s for free:
  switching between its /64s would multiply every address limit by up to 65,536. So
  each address limit also has a bucket per /48 with 16 times the capacity: one person
  gets at most 16 times the limit for each /48 they hold, while unrelated players in one
  provider's /48 rarely share a full bucket. Someone who gathers many /48s gets more;
  hiding them is the hosting step's job (a firewall, the proxy), not this limiter's.
  IPv4 addresses have no such grouping: one address is already scarce.
- **Behind a proxy (hosting step):** Tomcat replaces the remote address with the one in
  `X-Forwarded-For` only when the request comes from a trusted proxy
  (`server.forward-headers-strategy=native`, with the proxy's address as Tomcat's
  internal proxy), and then takes the last address the proxy added, not one the client
  wrote. The proxy must set the header itself (Caddy does by default). Until that is
  configured, a proxied deployment would put every player in one bucket, so the hosting
  step must not skip it.
- In dev, the Vite proxy makes every request come from the local machine (`127.0.0.1`
  or `::1`): one shared bucket, which is fine for one developer. A restart resets it.

### Storage: in memory

- **Buckets live in memory, with Bucket4j** (token-bucket arithmetic, giving tokens
  back, the wait until the next token) **in a Caffeine cache per limit** (Caffeine's
  version is managed by Spring Boot).
- **Bounded memory.** Each cache drops a bucket once it has been unused long enough to
  be full again (dropping it then changes nothing), and holds at most 50,000 buckets.
  An attacker with very many addresses could push other buckets out early; that only
  makes the limits looser for a while, never stricter.
- **A restart resets every limit.** Acceptable: restarts are rare, and an attacker
  can't cause one.
- **Not in the database:** it would add a write to every limited request, and one
  instance doesn't need shared state. With several instances, a new ADR moves the
  buckets to a shared store (Bucket4j supports JDBC and Redis).

### The answer: 429 with `Retry-After`

A refused request gets `429 Too Many Requests`, a problem detail like every other error
(`web/ApiExceptionHandler`), and a `Retry-After` header in whole seconds (rounded up),
the time until the bucket has a token again:

```http
HTTP/1.1 429
Retry-After: 180
Content-Type: application/problem+json

{ "status": 429, "title": "Too Many Requests", "instance": "/api/auth/login",
  "detail": "Too many requests. Wait 3 minutes, then try again." }
```

- The detail is written for players, like the others, with the wait in seconds under a
  minute and in whole minutes (rounded up) above.
- Every limit uses the same words; only the wait differs. A login refused by the
  address limit never waits more than 30 seconds, one refused by the account limit up
  to 6 minutes, so a wait over 30 seconds can only come from the account limit. That
  only tells that the name has had many failed logins in the last hour, which whoever
  caused them knows anyway; it never tells whether an account exists, since unknown
  names are limited the same way.
- "Wait 3 minutes, then try again" rather than "Try again in 3 minutes": the screens put
  a "Try again" button right after the detail.
- The check runs in the controllers, after Spring Security. A request without a valid
  CSRF token is refused (403) before it reaches a bucket; that costs nothing, so it
  doesn't need a limit.

### The frontend

- **Login and register forms:** no new logic. `CredentialsForm` already shows a problem
  detail's `detail` above the form and moves focus there, so the player reads "Too many
  requests. Wait 3 minutes, then try again." Tests cover it for both forms. The button
  stays usable: a retry gets a fresh answer with the time left.
- **Leaderboard screen:** a 429 shows the server's detail instead of "Something went
  wrong", with the "Try again" button.
- **Saving a round:** a 429 says "Couldn't save right now." followed by the server's
  detail, with the wait, and offers a retry. The round is kept like after any other
  failure that a retry can fix.
- `ApiError` doesn't carry `Retry-After`: the detail already says how long to wait, and
  nothing counts down.

## Consequences

- **Positive:** Password guessing is slow, from one machine or many. One address can
  create at most about 120 sessions an hour (about 1,900 when switching through an IPv6
  /48), kept for up to 7 days, and save 120 rounds an hour per account; filling the
  memory now takes many addresses over days. The rule for client addresses
  holds behind a proxy once the hosting step configures it. No new infrastructure.
- **Negative:** Players behind one address (a school, a shared network) share the
  address limits. Someone can lock accounts' owners out of logging in while they keep
  failing logins for them. One person with an IPv6 /48 gets 16 times the address
  limits. Many machines together can still create many sessions; the hosting step's
  persistent sessions move them out of memory. Two new dependencies (Bucket4j,
  Caffeine). Limits reset on restart.
- **Follow-up:**
  - Hosting: trust the proxy's `X-Forwarded-For` as above, and check it with a request
    that sends its own header. Turn on the proxy's access log (address, path, status):
    the limiter logs nothing, and finding who causes 429s or a lockout needs it.
  - If logins from shared networks get refused in practice, raise the address limit or
    key it on address and username together.
  - Password reset (next on the roadmap) needs its own limit per address and per account,
    so it can't be used to send mail in bulk.
