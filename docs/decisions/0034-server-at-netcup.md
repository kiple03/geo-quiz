# 0034. The server is at netcup, not OVHcloud

- **Status:** Accepted. Supersedes the choice of server in [ADR 0033](0033-hosting.md);
  the rest of it stays.
- **Date:** 2026-12-12

## Context

ADR 0033 chose an OVHcloud VPS-1. When it was time to order, OVHcloud's small servers were
sold out everywhere in the EU and only offered in Canada. Hetzner's were unavailable too.

## Decision

**One netcup VPS 500 G12.5** (2 vCores, 4 GB of memory, 64 GB of disk) with Ubuntu 24.04, in
the EU, paid by the month: €9.50 with 19% VAT. netcup is a German company.

## Consequences

- It costs more than the €5 a month planned. With no long term, the site can move: set up
  another server, restore a backup and change the DNS records.
- netcup's login is `root`, with an SSH key only after `setup-server.sh`.
- netcup has its own firewall in front of the server, which blocks mail until that rule is
  deleted (`docs/hosting.md`).
- The privacy page names netcup.

Not chosen: waiting for OVHcloud (no date for new stock), or its server in Canada (player data
stays in the EU where possible).
