# 0072. A site that catches its own outages

- **Status:** Accepted. Adds to [ADR 0033](0033-hosting.md) (deploys that go back) and
  [ADR 0035](0035-watching-the-site.md) (Better Stack).
- **Date:** 2026-12-27

## Context

On 27 December 2026 a release passed every check, went live and took the API down 25 minutes later:
each look at the leaderboards kept a database connection until none of the ten was left. It showed
three gaps.

- **Nothing tried the images before they were live.** CI tests the code; the images were built only
  for the deploy, whose checks were the page's first bytes and one look at `/api/health`.
- **A stuck backend stayed stuck.** Docker starts a container again when it stops, not when it is
  unhealthy.
- **Nobody was told about server errors or a filling disk.** A database without room stops, and the
  health check says so only when it is too late.

## Decision

- **A third CI job, `site`,** on every pull request and before every deploy. It builds both images and
  starts them with the real `deploy.sh` and `compose.yaml` (`deploy/check/start.sh`), with the hosted
  settings and rate limits and the made-up voyage. Then `deploy/check/check.mjs`:
  - opens the pages in Chrome, logged out and in, registers, plays a round and finds it saved. Any error
    in the console, blocked file or failed request fails it.
  - asks every GET address 15 times. The list is compared with the controllers, so a new address that
    isn't in it fails the check, too.

  The job also runs ShellCheck and actionlint.

- **A short version of that in `deploy.sh`,** against the real site and its data, before a version
  counts as good: eight public addresses, 12 times each. One that doesn't answer sends the site back to the
  version before by itself.
- **`watch.sh` on the server, every minute.**
  - A backend that is unhealthy at two checks in a row, with a healthy database, is started again: after
    two to three minutes in all. First Java writes what its threads were doing to the log, to find the
    cause. At most three times an hour. Never during a deploy (it takes the deploy's lock) and never one
    that was stopped by hand.
  - Every ten minutes it calls a third Better Stack heartbeat, which mails the owner when a container is
    down, the disk is 80% full, the backend logged more than 5 errors in ten minutes, or nothing is heard.
    Only that sentence is sent, never a line of the log.

## Consequences

- A pull request waits for one more job, of a few minutes. It is a check like the others, so it has to be
  added to the ruleset to be required; a deploy waits for it either way.
- A check that fails now and then would block releases. So it has few steps, and `deploy.sh` asks again
  before it calls an address broken.
- A backend that is only very busy can look stuck and be started again, which makes a rush worse for half a
  minute. The two checks and the limit keep that rare.
- The errors a player's browser meets are still seen by nobody.

Not chosen:

- **A container that restarts unhealthy ones (autoheal).** It needs Docker's socket, so root on the server,
  for someone else's code, and knows nothing of deploys.
- **An alert when a page is slow.** Nothing says yet what is slow on this server.
