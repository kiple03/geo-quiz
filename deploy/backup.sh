#!/usr/bin/env bash
# Backs up the database (ADR 0033): a dump, encrypted for a key that is not on this server,
# copied to Backblaze B2, where a rule of the bucket deletes it after 15 days at most.
# Every night from /etc/cron.d/paper-globe (setup-server.sh); by hand: ./backup.sh
set -euo pipefail
umask 077
cd "$(dirname "$(readlink -f "$0")")"
# Taken as it is, not run as shell. Plain values only (.env.example): Docker Compose would
# read quotes and $ in another way.
setting() { sed -n "s/^$1=//p" .env; }

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Without the rows of the login sessions: their ids are as good as passwords.
docker compose exec -T db pg_dump -U geoquiz -Fc \
  --exclude-table-data='spring_session*' geoquiz >"$work/dump"
# Read it whole: a dump that was cut off fails here, not when it is needed.
docker compose exec -T db pg_restore -f /dev/null <"$work/dump"

name="paper-globe-$(date -u +%Y-%m-%dT%H%M%SZ).dump.age"
age --recipient "$(setting BACKUP_PUBLIC_KEY)" --output "$work/$name" "$work/dump"

export RCLONE_CONFIG_B2_TYPE=b2
RCLONE_CONFIG_B2_ACCOUNT="$(setting B2_KEY_ID)"
RCLONE_CONFIG_B2_KEY="$(setting B2_APPLICATION_KEY)"
export RCLONE_CONFIG_B2_ACCOUNT RCLONE_CONFIG_B2_KEY
rclone --config /dev/null copyto "$work/$name" "b2:$(setting B2_BUCKET)/$name"

touch .last-backup
echo "Backed up to $name ($(stat -c %s "$work/$name") bytes)"
