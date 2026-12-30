#!/usr/bin/env bash
# Starts the two images on this machine the way the server does (ADR 0072): with deploy.sh and
# compose.yaml, at https://localhost, with a certificate of Caddy's own and the made-up voyage.
#   deploy/check/start.sh TAG FOLDER
# TAG is that of ghcr.io/kiple03/geo-quiz-backend and -web, built here; FOLDER, a new one, becomes
# the server's /opt/paper-globe. Needs Linux with Docker, and ports 80, 443 and 8080 free on 127.0.0.1.
# Afterwards, in FOLDER: docker compose down --volumes
set -euo pipefail

tag="${1:?usage: start.sh TAG FOLDER}"
folder="${2:?usage: start.sh TAG FOLDER}"
repo="$(cd "$(dirname "$0")/../.." && pwd)"

mkdir -p "$folder/incoming"
cp "$repo"/deploy/compose.yaml "$repo"/deploy/*.sh "$folder/incoming/"
# The check's player is the first account, so the admin (ADR 0071): it can ask for the statistics.
# The later of two lines counts, and these settings are read by Docker Compose alone.
sed -E 's/^(SITE_DOMAIN)=.*/\1=localhost/; s/^(DB_PASSWORD|MAIL_PASSWORD)=.*/\1=only-for-this-check/;
  s/^MAIL_HOST=.*/MAIL_HOST=localhost/; s/^ADMIN_ACCOUNT_ID=.*/ADMIN_ACCOUNT_ID=1/' "$repo/deploy/.env.example" >"$folder/.env"
cat >>"$folder/.env" <<SETTINGS
COMPOSE_FILE=compose.yaml:$repo/deploy/check/override.yaml${CHECK_OVERRIDE:+:$CHECK_OVERRIDE}
REPO=$repo
SETTINGS

# The web image's own settings, but on 127.0.0.1 alone: some of GitHub's machines have a program of
# their own on 127.0.0.2:443, and all addresses can't be had then (actions/runner-images#15496).
docker run --rm --entrypoint cat "ghcr.io/kiple03/geo-quiz-web:$tag" /etc/caddy/Caddyfile |
  sed '0,/^{$/s//{\n\tdefault_bind 127.0.0.1/' >"$folder/Caddyfile"
grep -q default_bind "$folder/Caddyfile"

# deploy.sh asks for the page with curl, which can't know this certificate.
echo insecure >"$folder/.curlrc"
KEEP_IMAGES=1 CURL_HOME="$(cd "$folder" && pwd)" bash "$folder/incoming/deploy.sh" "$tag"
