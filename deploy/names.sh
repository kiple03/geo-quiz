#!/usr/bin/env bash
# Usernames that shouldn't be on the site (docs/hosting.md, Everyday):
#   ./names.sh list        the names that exist but that a new account couldn't have
#   ./names.sh hidden      the players hidden now
#   ./names.sh hide NAME   takes a player off the leaderboards, and their page away
#   ./names.sh show NAME   brings them back
# A hidden player can go on playing, and is not told.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

sql() { docker compose exec -T db psql -U geoquiz -qAt -v ON_ERROR_STOP=1 -c "$1"; }

set_hidden() {
  # The rule for usernames, so the name is safe inside the SQL below.
  if [[ ! "$1" =~ ^[A-Za-z0-9_-]{3,20}$ ]]; then
    echo "Not a username: $1" >&2
    exit 1
  fi
  local name
  name="$(sql "UPDATE users SET hidden_from_leaderboards = $2
    WHERE lower(username) = lower('$1') RETURNING username")"
  if [[ -z "$name" ]]; then
    echo "No player is called $1" >&2
    exit 1
  fi
  echo "$name is now $3"
}

case "${1:-} $#" in
  'list 1')
    # The backend's own rules, in its container.
    sql 'SELECT username FROM users WHERE NOT hidden_from_leaderboards ORDER BY id' |
      docker compose exec -T backend \
        java -cp app.jar io.github.kiple03.geoquiz.account.UsernameCheck
    ;;
  'hidden 1') sql 'SELECT username FROM users WHERE hidden_from_leaderboards ORDER BY id' ;;
  'hide 2') set_hidden "$2" true hidden ;;
  'show 2') set_hidden "$2" false 'shown again' ;;
  *)
    sed -n '2,7s/^# \{0,1\}//p' "$0" >&2
    exit 1
    ;;
esac
