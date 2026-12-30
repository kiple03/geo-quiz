# 0083. No HTTP/3 for now

- **Status:** Accepted. Adds to [ADR 0033](0033-hosting.md).
- **Date:** 2026-12-28

## Context

On 28 December 2026 the live site hung now and then on a laptop and a phone: a page, a file or a save
got no answer, for up to a minute or until a reload. Everything the server is watched by stayed green.

- The page's own request waited with 0 bytes received, so it was not the game, the API or the database.
- From outside, with curl over HTTP/2, every request was answered within 1.1 seconds.
- A browser on the same laptop asked for small files for half an hour, over two HTTP/3 connections and over
  new TCP connections. For ten minutes one HTTP/3 connection was stuck: 15 requests got no answer in over 75
  seconds. In those minutes the other HTTP/3 connection answered 378 of 378, TCP 96 of 96, and other sites
  all of theirs. A new HTTP/3 connection then worked again.
- On 30 December it happened again, and the packets were counted on the server. On the stuck connection small
  packets went both ways, while the server's large ones (over 1,400 bytes) got no answer through. Two other
  connections from the same laptop got packets of the same size. Dropping only one connection's large packets
  on a copy gives the same hang: the browser takes the connection for alive and never leaves it.

So single HTTP/3 connections get stuck, and a browser keeps using one while it does. Caddy offers HTTP/3
(over UDP) by itself, and browsers change to it after the first visit. A copy of the web server answered
3,900 of 3,900 requests over HTTP/3 without a network in between, so the large packets probably go missing on
the way: where is not known. Caddy has no setting for the size of its HTTP/3 packets.

## Decision

**Caddy serves HTTP/1.1 and HTTP/2 only,** and sends `Alt-Svc: clear`, as browsers remember for 30 days
that a site has HTTP/3. The `site` check in CI looks for that header.

## Consequences

- HTTP/3 is a little faster on a bad mobile connection. The site is small and its files are cached, so
  little is lost.
- It is a pause: once the fault is found and can be fixed, HTTP/3 goes on again, with a new ADR.
- If the hangs go on, HTTP/3 wasn't all of it.
- The firewall still lets in UDP on port 443. Nothing listens there.
