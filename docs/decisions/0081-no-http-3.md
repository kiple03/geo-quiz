# 0081. No HTTP/3 for now

- **Status:** Accepted. Adds to [ADR 0033](0033-hosting.md).
- **Date:** 2026-12-28

## Context

On 28 December 2026 the live site hung now and then on a laptop and a phone: a page, a file or a save
got no answer, for up to a minute or until a reload. Everything the server is watched by stayed green.

- The page's own request waited with 0 bytes received, so it was not the game, the API or the database.
- From outside, with curl over HTTP/2, every request was answered within 1.1 seconds.
- In a browser on the same laptop, over HTTP/3, one small file got no answer for 40 seconds, while hundreds
  of others took under 0.2 seconds. Another connection from the laptop worked while one was stuck.

So single connections get stuck. Caddy offers HTTP/3 (over UDP) by itself, and browsers change to it after
the first visit. That it is the cause is likely, not proven: where the packets go missing is not known.

## Decision

**Caddy serves HTTP/1.1 and HTTP/2 only,** and sends `Alt-Svc: clear`, as browsers remember for 30 days
that a site has HTTP/3. The `site` check in CI looks for that header.

## Consequences

- HTTP/3 is a little faster on a bad mobile connection. The site is small and its files are cached, so
  little is lost.
- If the hangs go on, HTTP/3 wasn't the cause, and this can be taken back.
- The firewall still lets in UDP on port 443. Nothing listens there.
