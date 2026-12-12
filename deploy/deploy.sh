#!/usr/bin/env bash
# Starts a version of the site on the server (ADR 0033). The deploy job in
# .github/workflows/ci.yml uploads this folder's files to /opt/paper-globe/incoming and runs
#   incoming/deploy.sh <image tag>
# If the new version doesn't become healthy, the one before it is started again and this
# fails, and so does the job.
set -euo pipefail

tag="${1:?usage: deploy.sh <image tag>}"
[[ "$tag" =~ ^[0-9a-zA-Z._-]+$ ]] || { echo "Not an image tag: $tag" >&2; exit 2; }
cd "$(dirname "$(readlink -f "$0")")/.."

exec 9>.deploy.lock
flock 9

previous="$(sed -n 's/^IMAGE_TAG=//p' .env)"
use_tag() { sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$1/" .env; }
start() {
  docker compose pull --quiet && docker compose up -d --remove-orphans --wait --wait-timeout 240
}

if [[ -f compose.yaml ]]; then cp compose.yaml compose.previous.yaml; fi
cp incoming/compose.yaml compose.yaml
install -m 755 incoming/backup.sh backup.sh

use_tag "$tag"
if ! start; then
  echo "Version $tag did not start. Its last log lines:" >&2
  # Not the access log: it has players' addresses, and this goes to GitHub.
  docker compose logs --tail 60 backend web | grep -v http.log.access >&2 || true
  if [[ -n "$previous" && -f compose.previous.yaml ]]; then
    echo "Going back to $previous" >&2
    cp compose.previous.yaml compose.yaml
    use_tag "$previous"
    # Not start: its images are here already, and pulling them could be what fails.
    docker compose up -d --remove-orphans --wait --wait-timeout 240 ||
      echo "$previous doesn't start either" >&2
  fi
  exit 1
fi
echo "Running $tag"

# Images of versions long gone; the ones in use stay.
docker image prune --all --force --filter until=336h >/dev/null

# Shown as a warning on the job: a backup that stopped working is easy to miss.
if [[ -n "$previous" && -z "$(find . -maxdepth 1 -name .last-backup -mtime -2)" ]]; then
  echo "::warning::No successful database backup in the last 2 days. See docs/hosting.md, Backups."
fi
