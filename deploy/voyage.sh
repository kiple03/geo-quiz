#!/usr/bin/env bash
# Brings the Daily voyage's days from their private repository to the folder the backend reads
# (ADR 0068, docs/hosting.md step 10). Every ten minutes from /etc/cron.d/paper-globe; by hand:
# ./voyage.sh. Prints nothing about the days: they are a secret until they come.
# The backend says when they run out or can't be used (VOYAGE_HEARTBEAT_URL).
set -euo pipefail
umask 022 # the backend's own user reads them, through the container's mount
cd "$(dirname "$(readlink -f "$0")")"

repository="$(sed -n 's/^VOYAGE_REPOSITORY=//p' .env)"
[[ -n "$repository" ]] || exit 0

exec 9>.voyage.lock
flock --nonblock 9 || exit 0

# GitHub's own key is known beforehand, so nothing else can pose as it:
# https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints
known_hosts="$(mktemp)"
trap 'rm -f "$known_hosts"' EXIT
echo 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl' >"$known_hosts"
export GIT_SSH_COMMAND="ssh -i $HOME/.ssh/voyage -o IdentitiesOnly=yes -o BatchMode=yes \
  -o ConnectTimeout=20 -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$known_hosts"

[[ -d voyage-repository ]] || git init --quiet --initial-branch=main voyage-repository
# Plain files only.
git -C voyage-repository config core.symlinks false
git -C voyage-repository fetch --quiet --depth 1 "$repository" main
git -C voyage-repository reset --quiet --hard FETCH_HEAD
[[ -f voyage-repository/voyage.json ]] || exit 0
commit="$(git -C voyage-repository rev-parse HEAD)"
[[ "$commit" != "$(cat .voyage-commit 2>/dev/null)" ]] || exit 0

# Into the folder that is there, never a new one in its place: the container has this one mounted.
# Each file in one move, so half a file is never read.
put() {
  [[ -f "$1" && ! -L "$1" ]] || return 0
  cmp --silent "$1" "$2" && return
  cp "$1" "$2.new"
  mv "$2.new" "$2"
}
# Pictures first, as voyage.json names them. Old ones stay: the voyage in use may need them.
mkdir -p voyage/pictures
for picture in voyage-repository/pictures/*.webp; do
  put "$picture" "voyage/pictures/${picture##*/}"
done
put voyage-repository/voyage.json voyage/voyage.json
echo "$commit" >.voyage-commit
echo "Brought new days"
