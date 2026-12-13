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

# Through B2's S3 interface: Ubuntu's rclone (1.60) logs in to B2's own API in a way B2 no
# longer accepts. The key can't read files, so rclone mustn't look at the bucket or the file
# before or after the upload. A restore test is what shows that backups can be read.
endpoint="$(setting B2_S3_ENDPOINT)"
export RCLONE_CONFIG_B2_TYPE=s3 RCLONE_CONFIG_B2_PROVIDER=Other
export RCLONE_CONFIG_B2_ENDPOINT="https://$endpoint"
# s3.<region>.backblazeb2.com
RCLONE_CONFIG_B2_REGION="$(cut -d. -f2 <<<"$endpoint")"
RCLONE_CONFIG_B2_ACCESS_KEY_ID="$(setting B2_KEY_ID)"
RCLONE_CONFIG_B2_SECRET_ACCESS_KEY="$(setting B2_APPLICATION_KEY)"
export RCLONE_CONFIG_B2_REGION RCLONE_CONFIG_B2_ACCESS_KEY_ID RCLONE_CONFIG_B2_SECRET_ACCESS_KEY
rclone --config /dev/null --no-check-dest --s3-no-check-bucket --s3-no-head \
  copyto "$work/$name" "b2:$(setting B2_BUCKET)/$name"

touch .last-backup
echo "Backed up to $name ($(stat -c %s "$work/$name") bytes)"
