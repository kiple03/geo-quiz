#!/usr/bin/env bash
# The account that may open /statistics (ADR 0071; docs/hosting.md, Everyday):
#   ./admin.sh show        who it is now
#   ./admin.sh set NAME    makes it this account, and hides its player page
#   ./admin.sh none        nobody
# The account must be registered on the site first. The site is away for a moment while the
# backend starts again.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

sql() { docker compose exec -T db psql -U geoquiz -qAt -v ON_ERROR_STOP=1 -c "$1"; }

# Writes the id to .env, as a deploy reads it too, and starts the backend with it.
use_id() {
  exec 9>.deploy.lock
  flock 9
  if grep -q '^ADMIN_ACCOUNT_ID=' .env; then
    sed -i "s/^ADMIN_ACCOUNT_ID=.*/ADMIN_ACCOUNT_ID=$1/" .env
  else
    printf '\nADMIN_ACCOUNT_ID=%s\n' "$1" >>.env
  fi
  docker compose up -d --wait --wait-timeout 240 backend
}

case "${1:-} $#" in
  'show 1')
    id="$(sed -n 's/^ADMIN_ACCOUNT_ID=//p' .env)"
    name=''
    if [[ "$id" =~ ^[0-9]+$ ]]; then name="$(sql "SELECT username FROM users WHERE id = $id")"; fi
    echo "${name:-Nobody}"
    ;;
  'set 2')
    # The rule for usernames, so the name is safe inside the SQL below.
    if [[ ! "$2" =~ ^[A-Za-z0-9_-]{3,20}$ ]]; then
      echo "Not a username: $2" >&2
      exit 1
    fi
    id="$(sql "UPDATE users SET hidden_from_leaderboards = true
      WHERE lower(username) = lower('$2') RETURNING id")"
    if [[ -z "$id" ]]; then
      echo "No account is called $2: register it on the site first" >&2
      exit 1
    fi
    use_id "$id"
    echo "$2 is now the admin"
    ;;
  'none 1')
    use_id ''
    echo "Nobody is the admin now"
    ;;
  *)
    sed -n '2,7s/^# \{0,1\}//p' "$0" >&2
    exit 1
    ;;
esac
