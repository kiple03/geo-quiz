#!/usr/bin/env bash
# Backs up the database (ADR 0033): a dump, encrypted for a key that is not on this server,
# copied to Backblaze B2, where a rule of the bucket deletes it after 15 days at most.
# Every night from /etc/cron.d/paper-globe (setup-server.sh); by hand: ./backup.sh
set -euo pipefail
umask 077
cd "$(dirname "$(readlink -f "$0")")"
set -a
# shellcheck source=/dev/null
. ./.env
set +a

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Without the rows of the login sessions: their ids are as good as passwords.
docker compose exec -T db pg_dump -U geoquiz -Fc \
  --exclude-table-data='spring_session*' geoquiz >"$work/dump"
# A dump that was cut off can't be listed.
docker compose exec -T db pg_restore --list <"$work/dump" >/dev/null

name="paper-globe-$(date -u +%Y-%m-%dT%H%M%SZ).dump.age"
age --recipient "$BACKUP_PUBLIC_KEY" --output "$work/$name" "$work/dump"

export RCLONE_CONFIG_B2_TYPE=b2
export RCLONE_CONFIG_B2_ACCOUNT="$B2_KEY_ID"
export RCLONE_CONFIG_B2_KEY="$B2_APPLICATION_KEY"
rclone --config /dev/null copyto "$work/$name" "b2:$B2_BUCKET/$name"

touch .last-backup
echo "Backed up to $name ($(stat -c %s "$work/$name") bytes)"
