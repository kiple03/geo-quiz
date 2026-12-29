# Hosting (ADR 0033)

One server, Docker Compose. The guide (setup, everyday, restore) is [docs/hosting.md](../docs/hosting.md). `deploy` in
`ci.yml` runs after all checks on `main`, when the repository variable `DEPLOY_ENABLED` is `true`: it builds both images
and runs `deploy.sh` on the server, which goes back to the last version that worked if the new one doesn't.
CI also runs monthly, which redeploys `main` with fresh images.

- A migration must leave the version before it working (add first, remove in a later release), or going back
  breaks the site.
- Caddy (`web/Caddyfile`) sets the security headers and the CSP: this site only, no inline `<style>`, `style=""`
  in HTML, or script but the theme's, whose hash `csp.mjs` works out (React's `style` prop is fine). Dev has no CSP, so
  check a new kind of resource in the web image.
- The site's files are compressed when the image is built (`compress.mjs`), never per visitor: that took more memory
  than the server has with a few hundred players at once.
- The repository and its job logs are public: a deploy prints no log lines of the server, nor the heartbeats' addresses.
- HTTP/3 is off (ADR 0083). curl and most tools never used it, so they don't show what a browser on it meets.
- Caddy must stay on the host's network and the backend on `127.0.0.1` only: the rate limits trust the address Caddy
  passes on (ADR 0015, `HostedSiteTests`).
- A new setting goes in `application-prod.properties`, `compose.yaml`, `.env.example` and the server's `.env`, the last
  one before the deploy.
- Watching (ADR 0035): Better Stack checks `/` and `/api/health`, and has optional heartbeats called by `backup.sh`, the
  `deploy` job and the backend's `voyage/VoyageWatch`.
- `voyage.sh` fetches the voyage's days every ten minutes from their private repository into `/opt/paper-globe/voyage`,
  mounted read-only as `/voyage`.
- `watch.sh` (every minute, by cron) starts a stuck backend again and calls the Server heartbeat (ADR 0072). It takes the
  deploy's lock.
- `check/` tries the built images the way the server runs them (CI job `site`, ADR 0072): `start.sh`, then `check.mjs`.
  A new GET address goes in its `ADDRESSES`, a new page in `PAGES`. The job also runs ShellCheck and actionlint.
