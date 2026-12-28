#!/usr/bin/env bash
# Prepares a new Ubuntu server for the site (ADR 0033, docs/hosting.md). Run once, as root:
#   bash setup-server.sh "ssh-ed25519 AAAA... deploy"
# with the public key the deploy job logs in with. Running it again changes nothing.
set -euo pipefail

deploy_key="${1:?usage: setup-server.sh \"<public key of the deploy job>\"}"
[[ "$deploy_key" == ssh-* ]] || { echo "That is not a public key (ssh-...)" >&2; exit 2; }
[[ "$(id -u)" == 0 ]] || { echo "Run this as root" >&2; exit 2; }

# Passwords are turned off below: without a key for your own login you would be locked out.
admin="${SUDO_USER:-root}"
admin_home="$(getent passwd "$admin" | cut -d: -f6)"
if [[ ! -s "$admin_home/.ssh/authorized_keys" ]]; then
  echo "$admin has no SSH key on this server yet. Add yours first (docs/hosting.md)." >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get upgrade -yq
apt-get install -yq age cron curl docker.io docker-compose-v2 git nano rclone ufw unattended-upgrades

# Security updates by themselves, with a restart at night when one needs it.
cat >/etc/apt/apt.conf.d/60-paper-globe <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:30";
CONF

# SSH with a key only. The first value sshd reads wins, hence the 00.
cat >/etc/ssh/sshd_config.d/00-paper-globe.conf <<'CONF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
CONF
# Ubuntu starts sshd on the first connection: its folder may not be there yet.
install -d -m 755 /run/sshd
sshd -t
systemctl try-reload-or-restart ssh

# Only SSH and the site can be reached from outside.
ufw default deny incoming
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443
# It would log the address of everyone it stops to files that are kept for weeks (see below).
ufw logging off
ufw --force enable

# Logs, with players' addresses, go after 14 days: the privacy page says so. Not to rsyslog,
# which would keep a copy in /var/log/syslog for 5 weeks. Files are read by name, whatever
# their folder, and the last one wins: after Ubuntu's own syslog.conf, hence the zz.
install -d /etc/systemd/journald.conf.d
cat >/etc/systemd/journald.conf.d/zz-paper-globe.conf <<'CONF'
[Journal]
Storage=persistent
ForwardToSyslog=no
MaxRetentionSec=13day
MaxFileSec=1day
SystemMaxUse=2G
CONF
systemctl restart systemd-journald

# The deploy job's user. Whoever can use Docker can become root, so its key is as valuable as
# yours.
id deploy &>/dev/null || useradd --create-home --shell /bin/bash deploy
usermod -aG docker deploy
install -d -o deploy -g deploy -m 700 /home/deploy/.ssh
printf 'no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty %s\n' "$deploy_key" \
  >/home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys

install -d -o deploy -g deploy -m 750 /opt/paper-globe /opt/paper-globe/incoming

systemctl enable --now cron docker

# A backup every night, new days of the Daily voyage every ten minutes, and a look at the site every
# minute; what they say goes to the log (journalctl -t paper-globe-backup, -t paper-globe-voyage,
# -t paper-globe-watch).
cat >/etc/cron.d/paper-globe <<'CONF'
17 3 * * * deploy [ ! -x /opt/paper-globe/backup.sh ] || /opt/paper-globe/backup.sh 2>&1 | logger -t paper-globe-backup
*/10 * * * * deploy [ ! -x /opt/paper-globe/voyage.sh ] || /opt/paper-globe/voyage.sh 2>&1 | logger -t paper-globe-voyage
* * * * * deploy [ ! -x /opt/paper-globe/watch.sh ] || /opt/paper-globe/watch.sh 2>&1 | logger -t paper-globe-watch
CONF

echo "Done. Next: /opt/paper-globe/.env (docs/hosting.md)."
