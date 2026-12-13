# 0035. Watching the site: Better Stack, and a monthly deploy

- **Status:** Accepted. Carries out what [ADR 0033](0033-hosting.md) left open ("nothing
  watches the site from outside yet").
- **Date:** 2026-12-13

## Context

The site runs on one server, looked after by one person. Three things could go wrong without
anyone noticing:

- **Backups.** The nightly backup only writes to the server's log. A deploy warns about an old
  one, but only when there is a deploy, and Backblaze deletes every backup after 15 days at most:
  two quiet weeks of failures leave none at all.
- **Outages.** Nothing checks the site from outside.
- **Old images.** Ubuntu installs its own security updates, but not those inside the
  containers: Caddy, the Java runtime and PostgreSQL only get new images when a deploy builds
  and pulls them.

It has to be free and simple.

## Decision

- **Better Stack's free plan**, one account for all of it: two uptime monitors and two
  heartbeats of its ten, with alerts by e-mail.
- **Uptime**: `https://paperglobe.world/` and `/api/health`, every 3 minutes, from outside.
  `/api/health` is down when the backend or its database is.
- **Backup heartbeat**: `backup.sh` calls it after the upload, and its `/fail` when any step
  fails. Better Stack mails on a failure, and when a day and 6 hours pass without either, which
  also covers a dead server or a cron job that didn't run. The URL is the optional
  `BACKUP_HEARTBEAT_URL` in the server's `.env`; without it the backup works as before. A
  heartbeat that can't be reached doesn't fail a backup that worked.
- **A monthly deploy**: CI also runs on a schedule, on the 3rd of every month, and so deploys
  `main` again. The images are built with `--pull` and PostgreSQL's is pulled, so each gets the
  newest image of its tag (the same major version).
- **Deploy heartbeat**: after a deploy that worked, the job calls a second heartbeat (the
  optional secret `DEPLOY_HEARTBEAT_URL` of the `production` environment). It alerts after 31
  days and a 7-day grace period without one. GitHub turns schedules off in a public repository
  after 60 days without activity, and the image tags float, so this is the one thing that
  notices when the images have stopped being renewed, whatever the reason.
- **The privacy page doesn't change**: Better Stack sees the public pages and the server's
  address, never a player's data or address. The owner's account there holds only the owner's
  own address.

## Consequences

- A heartbeat's URL is as good as a password for that heartbeat (anyone with it could make it
  look fine), so it stays in `.env` and a GitHub secret, and is never printed.
- A version put back by running an old deploy job again lasts until the next deploy, the
  monthly one included: to keep it, revert on `main` or set `DEPLOY_ENABLED` to `false`.
- A monthly deploy that fails goes back like any other, and GitHub mails the owner. Going back
  also puts back the database's image: its tag floats, so `deploy.sh` notes the image the
  database ran on before pulling, and tags it again before starting the old version.
- Better Stack, Inc. is a US company, which says it processes data mainly in the EU. It gets
  no player data, so that is acceptable here.
- The free plan checks every 3 minutes, so a short outage can go unseen. That's acceptable for
  a game nobody depends on.

Not chosen:

- **healthchecks.io for the heartbeats plus UptimeRobot for the uptime checks.** That works too
  (healthchecks.io is in Latvia), but needs two accounts.
- **Dependabot for the images.** The tags float (`caddy:2-alpine`), and Dependabot changes the
  versions and digests written in the files. It would need the images pinned, and would make a
  pull request to merge every few weeks: more work than a monthly build, for the same images.
- **Mail from the server itself** on a failed backup. That needs a mail setup on the host, and
  says nothing when the server is down.
