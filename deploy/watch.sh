#!/usr/bin/env bash
# Looks after the running site (ADR 0072): every minute from /etc/cron.d/paper-globe; by hand:
# ./watch.sh
# - Starts the backend again when it is stuck: Docker only does that for one that stopped.
# - Every ten minutes it tells Better Stack how things are, if SERVER_HEARTBEAT_URL is set: a
#   container that is down, a filling disk or many errors in the backend's log make it mail the
#   owner, and so does hearing nothing. Never a line of the log itself: it can have players' data.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

STUCK_CHECKS=2       # checks in a row, so for about two minutes with Docker's own
RESTARTS_AN_HOUR=3   # more would not help either
DISK_FULL=80         # percent
ERRORS=5             # in ten minutes

mkdir -p .watch
touch .watch/last # deploy.sh warns when this is old
# Not during a deploy, which starts and stops things itself; nor beside another check.
exec 9>.deploy.lock
flock --nonblock 9 || exit 0

heartbeat_url="$(sed -n 's/^SERVER_HEARTBEAT_URL=//p' .env)"
# Fine without words, else what is wrong. The URL is as good as a password for the heartbeat: it
# is never printed.
report() {
  touch .watch/reported
  [[ -z "${1:-}" ]] || echo "$1"
  [[ -z "$heartbeat_url" ]] ||
    curl --fail --silent --max-time 10 --retry 3 --retry-all-errors --retry-delay 5 \
      --output /dev/null ${1:+--data-raw "$1"} "$heartbeat_url${1:+/1}" ||
    echo "Couldn't tell Better Stack (curl exit $?)"
}

# A Docker that hangs must not keep the deploy's lock.
docker() { timeout 90 docker "$@"; }
# Docker calls a container that keeps crashing "starting" each time it tries again: so also one that
# Docker started again since the last look is down.
state() {
  local id restarts status before
  read -r id restarts status < <(docker inspect --format \
    '{{.Id}} {{.RestartCount}} {{if .State.Restarting}}crashing{{else if .State.Running}}{{.State.Health.Status}}{{else}}stopped{{end}}' \
    "paper-globe-$1-1" 2>/dev/null) || status=missing
  before="$(cat ".watch/seen-$1" 2>/dev/null || true)"
  echo "$id $restarts" >".watch/seen-$1"
  if [[ "${before% *}" == "$id" && -n "$id" ]] && ((restarts > ${before#* })); then status=crashing; fi
  echo "$status"
}
# How many checks in a row something was so: counted in a file, from 0 again when it isn't.
in_a_row() {
  local count=0
  if "${@:2}"; then count=$(($(cat ".watch/$1" 2>/dev/null || echo 0) + 1)); fi
  echo "$count" | tee ".watch/$1"
}

down=''
declare -A states
for service in db backend web; do
  now="$(state "$service")"
  states[$service]="$now"
  [[ "$now" == healthy || "$now" == starting ]] || down+="$service is $now. "
done
checks="$(in_a_row down test -n "$down")"
is_stuck() { [[ "${states[backend]}" == unhealthy && "${states[db]}" == healthy ]]; }
stuck="$(in_a_row stuck is_stuck)"

# Only one that runs but doesn't answer. One that was stopped by hand stays so, and without the
# database a new start changes nothing.
if ((stuck >= STUCK_CHECKS)); then
  find .watch -name 'restart-*' -mmin +60 -delete
  if (($(find .watch -name 'restart-*' | wc -l) < RESTARTS_AN_HOUR)); then
    # Java writes what each of its threads was doing to the log: the way to the cause.
    docker exec paper-globe-backend-1 kill -QUIT 1 || true
    sleep 2
    # Before the restart: one that fails counts too.
    touch ".watch/restart-$(date +%s)"
    echo 0 | tee .watch/down >.watch/stuck
    docker restart -t 20 paper-globe-backend-1 >/dev/null || true
    report 'The backend was stuck and has been started again.'
    exit 0
  fi
fi

[[ -z "$(find .watch -name reported -mmin -10)" ]] || exit 0
# Not after a single look: it may be a server that is just starting.
((checks != 1)) || exit 0

trouble="$down"
disk="$(df --output=pcent . /var/lib/docker | tr -dc '0-9\n' | sort -n | tail -1)"
((disk < DISK_FULL)) || trouble+="The disk is $disk% full. "
# "<time> ERROR <process id> --- ..."; the lines of a stack trace don't look like that.
errors="$(docker logs --since 10m paper-globe-backend-1 2>&1 | grep -cE '^[^ ]+ +ERROR ' || true)"
((errors <= ERRORS)) || trouble+="The backend logged $errors errors in 10 minutes. "
report "${trouble% }"
