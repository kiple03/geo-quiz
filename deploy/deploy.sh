#!/usr/bin/env bash
# Starts a version of the site on the server (ADR 0033). The deploy job in
# .github/workflows/ci.yml uploads this folder's files to /opt/paper-globe/incoming and runs
#   incoming/deploy.sh <image tag>
# If the new version doesn't work, the last one that did is started again and this fails, and
# so does the job.
# shellcheck disable=SC2329 # main hands the functions to another bash
set -euo pipefail

# Everything is in functions, and main exits: a deploy that uploads this file while an
# earlier one still runs doesn't change what that one does.

setting() { sed -n "s/^$1=//p" .env; }
use_tag() { sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$1/" .env; }
up() { docker compose up -d --wait --wait-timeout 240 "$@"; }

# The backend first, while the old Caddy holds its requests; Caddy's own restart is short.
start() { up backend && up --remove-orphans; }

# The site as a player gets it, through Caddy. The first time, Caddy has to get a certificate.
page_loads() {
  local domain
  domain="$(setting SITE_DOMAIN)"
  for _ in {1..30}; do
    if curl --silent --fail --max-time 5 --resolve "$domain:443:127.0.0.1" "https://$domain/" |
      grep '<div id="root"' >/dev/null; then
      return 0
    fi
    sleep 2
  done
  echo "https://$domain/ doesn't show the site" >&2
  return 1
}

# The status an address of the API answers with; tried again when it is not one of those expected,
# as a backend that has just started can be slow.
api_answers() {
  local domain path="$1" expected="$2" status
  domain="$(setting SITE_DOMAIN)"
  for _ in {1..3}; do
    status="$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 15 \
      --resolve "$domain:443:127.0.0.1" "https://$domain$path")" || true
    [[ ! "$status" =~ ^($expected)$ ]] || return 0
    sleep 2
  done
  echo "https://$domain$path answers $status" >&2
  return 1
}

# Each address more often than the backend has database connections (10), so that one that never
# gives them back fails now, not after half an hour of players (27 December 2026, ADR 0072). Below
# the limits for one address: 60 leaderboards, 30 players' pages a minute.
api_works() {
  local path expected
  while read -r path expected; do
    for _ in {1..12}; do
      api_answers "$path" "$expected" || return 1
    done
  done <<'ADDRESSES'
/api/session 200
/api/leaderboards 200
/api/leaderboards/map-click?method=click 200
/api/leaderboards/fill-the-map 200
/api/leaderboards/states-and-counties?country=us 200
/api/players/nobody 200|404
/api/voyage 200|404
/api/voyage/round 200|404
ADDRESSES
  api_answers /api/health 200
}

deploy() {
  local tag="$1" good db_ref='' db_image=''
  exec 9>.deploy.lock
  flock 9

  # The last version that worked, with its compose file: not what .env says, which after a
  # deploy that was cut off is a version nobody has seen working.
  good="$(cat good/tag 2>/dev/null || true)"
  # The database's image tag floats (postgres:18-alpine), so the pull below can bring a newer
  # image under it. Noted here, so that going back also takes back the one it ran on.
  read -r db_ref db_image < <(docker inspect --format '{{.Config.Image}} {{.Image}}' \
    "$(docker compose ps -q db 2>/dev/null)" 2>/dev/null) || true

  # Before Docker makes it, as root: voyage.sh has to write in it.
  mkdir -p voyage
  cp incoming/compose.yaml compose.yaml
  use_tag "$tag"
  if ! { docker compose pull --quiet && start && page_loads && api_works; }; then
    # No log lines here: this goes to GitHub, where everyone can read it, and they can have
    # players' data (a failed migration names the whole row).
    echo "Version $tag doesn't work. Why is in the server's log (docs/hosting.md, Everyday):" >&2
    echo "  journalctl CONTAINER_NAME=paper-globe-backend-1 --since '30 min ago'" >&2
    if [[ -n "$good" ]]; then
      echo "Going back to $good" >&2
      cp good/compose.yaml compose.yaml
      use_tag "$good"
      if [[ -n "$db_image" ]]; then
        docker tag "$db_image" "$db_ref" || echo "Couldn't put back the database's image" >&2
      fi
      # Without pulling: its images are here, and pulling could be what failed.
      start || echo "$good doesn't start either" >&2
    fi
    return 1
  fi
  # Only now: after going back, the nightly backup must still fit the version that runs.
  install -m 755 incoming/backup.sh backup.sh
  install -m 755 incoming/names.sh names.sh
  install -m 755 incoming/admin.sh admin.sh
  install -m 755 incoming/voyage.sh voyage.sh
  install -m 755 incoming/watch.sh watch.sh
  mkdir -p good
  cp compose.yaml good/compose.yaml
  echo "$tag" >good/tag
  echo "Running $tag"

  # Images of versions long gone; the ones in use stay.
  # Not on a computer that only tries the site (check/start.sh): it can have others.
  [[ -n "${KEEP_IMAGES:-}" ]] ||
    docker image prune --all --force --filter until=336h >/dev/null || true

  # Shown as a warning on the job: a backup that stopped working is easy to miss.
  if [[ -n "$good" && -z "$(find . -maxdepth 1 -name .last-backup -mtime -2)" ]]; then
    echo "::warning::No successful database backup in the last 2 days. See docs/hosting.md, Backups."
  fi
  if [[ -n "$good" && -z "$(find .watch -name last -mmin -60 2>/dev/null)" ]]; then
    echo "::warning::Nothing looks after the server: watch.sh doesn't run. See docs/hosting.md, step 11."
  fi
}

main() {
  local tag="${1:?usage: deploy.sh <image tag>}" log pid status=0
  [[ "$tag" =~ ^[0-9a-zA-Z._-]+$ ]] || { echo "Not an image tag: $tag" >&2; exit 2; }
  cd "$(dirname "$(readlink -f "$0")")/.."

  # On its own, with its output in a file that is followed here: if the job is cancelled or the
  # connection drops, the deploy still finishes, or goes back.
  log="$(mktemp)"
  export -f setting use_tag up start page_loads api_answers api_works deploy
  # shellcheck disable=SC2016 # expanded by the inner bash
  setsid bash --norc -euo pipefail -c 'deploy "$1"' deploy "$tag" >"$log" 2>&1 </dev/null &
  pid=$!
  tail --pid="$pid" --follow --lines=+1 "$log"
  wait "$pid" || status=$?
  rm -f "$log"
  exit "$status"
}

main "$@"
