# Hosting

How the site runs, how to set it up from nothing, and what to do when something is wrong.
The choices and their reasons are in [ADR 0033](decisions/0033-hosting.md), and the server's
provider in [ADR 0034](decisions/0034-server-at-netcup.md).

| What       | Where                                                                     |
| ---------- | ------------------------------------------------------------------------- |
| Site       | `https://paperglobe.world`                                                |
| Server     | netcup VPS 500 G12.5, Ubuntu 24.04, everything in `/opt/paper-globe`      |
| Containers | `web` (Caddy with the frontend), `backend`, `db` (`deploy/compose.yaml`)  |
| Settings   | `/opt/paper-globe/.env` on the server only (`deploy/.env.example`)        |
| Mail       | Lettermint                                                                |
| Backups    | Every night, encrypted, to a Backblaze B2 bucket; deleted after 15 days   |
| Deploys    | The `deploy` job in `.github/workflows/ci.yml`, after CI passes on `main` |

## Setting it up

Commands marked **PC** run in PowerShell in the repo's folder; **server** ones over SSH.
`SERVER_IP` is the server's IPv4 address.

Keep in a password manager, as nothing else has them: the backup's private key (step 4),
`DB_PASSWORD`, the Lettermint token and the B2 keys.

### 1. Server

1. Order a netcup **VPS 500 G12.5** with a term of **1 month** (the page starts on 24), in
   the EU ("Keine Präferenz Europa" is the cheapest), with **IPv4 and IPv6**. One mail has
   the login for the Server Control Panel (SCP), where you change its password first; it isn't
   the one of your customer account. A second mail says the server is ready. In the customer
   account, under **Master Data → Order Processing**, make the data processing agreement.
2. It comes with Debian. In the SCP, under **Media → Images → Official Images**, install
   **Ubuntu 24.04 UEFI amd64** with the **large partition** and the locale **en_US.UTF-8**.
   That wipes the server. The SCP then shows the new password of the user `root`, once.
3. netcup's own firewall stops all mail at first. In the SCP, under **Firewall**, delete the
   policy **netcup Mail block** and save.
4. **PC**: only if `$HOME\.ssh\id_ed25519` doesn't exist yet, make your own SSH key. Never
   overwrite one you have.

   ```powershell
   ssh-keygen -t ed25519
   ```

   Put it on the server, with the password from the SCP:

   ```powershell
   Get-Content $HOME\.ssh\id_ed25519.pub | ssh root@SERVER_IP "mkdir -p -m 700 .ssh && cat >> .ssh/authorized_keys"
   ```

   `ssh root@SERVER_IP` now has to work without the server's password, or the next step
   stops.

5. **PC**: make the key GitHub deploys with (no passphrase: press Enter twice).

   ```powershell
   ssh-keygen -t ed25519 -C deploy -f $HOME\.ssh\paper-globe-deploy
   ```

   Then copy the setup files, and put the command of the next step on the clipboard.

   ```powershell
   scp -r deploy root@SERVER_IP:
   "bash deploy/setup-server.sh `"$((Get-Content $HOME\.ssh\paper-globe-deploy.pub).Trim())`"" | Set-Clipboard
   ```

6. **Server**: paste that command, which has the public key in it. It installs Docker, age and
   rclone, turns on the firewall, security updates and 14-day logs, and turns off SSH passwords.
   **Keep this session open** until a second `ssh root@SERVER_IP` works.

   ```sh
   bash deploy/setup-server.sh "ssh-ed25519 AAAA... deploy"
   ```

### 2. Domain

First see if the server's IPv6 works. **Server**:

```sh
curl -6 https://icanhazip.com
```

This should print an IPv6 address in the server's range, which the SCP shows under
**Network**. If it fails, set it up on the server first, or leave the `AAAA` record out for
now: with a record that leads nowhere, the site is slow or broken for players on IPv6.

At Porkbun, remove the parking records and add:

| Type   | Host    | Value             |
| ------ | ------- | ----------------- |
| `A`    | (empty) | the server's IPv4 |
| `AAAA` | (empty) | the server's IPv6 |

Caddy gets the certificate by itself once these point at the server.

### 3. Mail

At Lettermint, make a project, add the domain and turn on SMTP for the project (on its
**API tokens** tab; without it the server's login is refused). Add the
DNS records it shows (SPF, DKIM and DMARC), then select **Verify all** on the domain's DNS
page. Leave open and click tracking off: a tracked link would give away password reset links.
The project's API token is `MAIL_PASSWORD`.

Lettermint reviews every new account by hand before its first mail: fill in **Request
verification** on its **Getting started** page (transactional mail, the site's address, the
lowest volume, and that players add an address only if they want and can remove it). Mail sent
before that is lost, not sent later.

DMARC starts as `p=none`, which stops nobody from sending mail in the site's name. Once the
site's own mail arrives with SPF and DKIM passed (the mail's headers say so), change it to
`v=DMARC1; p=quarantine`.

### 4. Backups

1. Make a Backblaze account **in the EU Central region** (it can't be changed later), and
   a **private** bucket. Turn on **Object Lock** for it, with a default retention of **13**
   days: the server's key can't delete files, but it can hide them, and the rule below would
   then delete them early. A locked file stays until its 13 days are over.
2. Give the bucket a custom lifecycle rule for all files (an empty prefix): hide after
   **13** days, delete **1** day after hiding. Rules run once a day, so a backup is gone
   after 15 days at most, as the privacy page says.
3. **PC**: make a key that can add files to that bucket but not delete or unlock them. The
   website's own keys can do more, so a break-in on the server could wipe the backups.
   Docker Desktop has to run. `account authorize` asks for a master key, made on the website.
   It can't be deleted there: generate another one afterwards, which ends the first, and don't
   save it. Run these one at a time, as the second one asks for that key.

   ```powershell
   docker run --rm -it --entrypoint sh backblazeit/b2
   ```

   ```sh
   b2 account authorize
   ```

   ```sh
   b2 key create --bucket BUCKET paper-globe-server listBuckets,listFiles,writeFiles
   ```

   It prints the key's id (`B2_KEY_ID`) and the key (`B2_APPLICATION_KEY`), once. The
   bucket's **Endpoint** on the website (`s3.eu-central-003.backblazeb2.com`) is
   `B2_S3_ENDPOINT`.

4. **PC**: make the key pair backups are encrypted with.

   ```powershell
   winget install FiloSottile.age
   age-keygen -pq=false -o $HOME\paper-globe-backup.key
   ```

   `-pq=false` because Ubuntu 24.04's `age` can't use the newer, very long `age1pq1...` keys.
   The printed public key (`age1...`, about 60 characters) is `BACKUP_PUBLIC_KEY`. Move the
   whole file to the password manager and delete it from the PC. **Without it no backup can
   ever be read**, and it must never be on the server.

### 5. Settings

**Server**: fill in every line but `IMAGE_TAG`. The first command leaves a file that is
already there alone.

```sh
[ -e /opt/paper-globe/.env ] || install -o deploy -g deploy -m 600 ~/deploy/.env.example /opt/paper-globe/.env
openssl rand -hex 24   # DB_PASSWORD
nano /opt/paper-globe/.env
```

### 6. GitHub

In the repository's settings:

- **Environments**: make `production`, allow only the branch `main`, and add the secret
  `DEPLOY_SSH_KEY`: the whole file `paper-globe-deploy` (the one without `.pub`). Then
  delete both files from the PC.
- **Secrets and variables → Actions → Variables**:

  | Variable             | Value                                                                                                                                    |
  | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
  | `SITE_DOMAIN`        | `paperglobe.world`                                                                                                                       |
  | `DEPLOY_HOST`        | the server's IPv4                                                                                                                        |
  | `DEPLOY_KNOWN_HOSTS` | what this prints on the **server** (with its address filled in): `echo "SERVER_IP $(cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)"` |
  | `DEPLOY_ENABLED`     | `true`, last: it turns deploys on                                                                                                        |

### 7. First deploy

Run the CI workflow on `main` by hand (Actions → CI → Run workflow). Then check:

- The site plays at its domain, and `http://` goes to `https://`.
- Register, add an email address, confirm it, reset the password, save a round.
- Run the workflow again: you are still logged in.
- Phone on mobile data and PC are told apart: `journalctl` (below) shows two addresses.
- Make a backup by hand and restore it (below).

### 8. The `dev` branch

Once the site works, **PC**:

```powershell
git switch main
git pull
git switch -c dev
git push -u origin dev
```

In the repository's settings, under **Rules → Rulesets**, add `dev` to the target branches of
the ruleset for `main`, so pull requests to it need the same two checks.

## Everyday

- **Release**: work goes to `dev`; a pull request from `dev` to `main` is a release, and
  merging it deploys.
- **A deploy failed**: the last version that worked is running again. Why is in the server's
  log (below); the job's log on GitHub is public, so it only says that it failed.
- **Go back to an older version**: run the `deploy` job of its run on `main` again, which
  GitHub allows for 30 days. After that, or to keep it that way, press **Revert** on the merged
  release pull request: that makes a pull request to `main`, and merging it deploys. Then merge
  `main` into `dev`, and bring the change back there (revert the revert) once it is fixed.
  Neither way undoes database migrations, so a migration must leave the version before it
  working: add first, remove in a later release.
- **Look around** on the server (`ssh root@SERVER_IP`):

  ```sh
  su - deploy
  cd /opt/paper-globe
  docker compose ps
  docker compose logs --tail 100 backend
  docker compose exec db psql -U geoquiz
  ```

  And as `root`, also the logs of containers that are gone, e.g. of a failed deploy:

  ```sh
  journalctl CONTAINER_NAME=paper-globe-backend-1 --since "30 min ago"
  journalctl CONTAINER_NAME=paper-globe-web-1 --since today
  ```

- **Changed `.env`**: `docker compose up -d --wait` in that folder. A new `DB_PASSWORD`
  has to be set in the database first (`ALTER USER geoquiz PASSWORD '...'`).
- **Stop deploys**: set `DEPLOY_ENABLED` to `false`.

## Backups

Every night at 03:17 (server time); each deploy warns when the last good one is over two
days old. By hand, as `deploy`: `/opt/paper-globe/backup.sh`. What the nightly one said:
`journalctl -t paper-globe-backup` (as `root`).

### Restore

This replaces everything in the database. On a new server, set it up and deploy first.

1. **PC**: download the newest `.dump.age` from the bucket on Backblaze's website, put the
   private key from the password manager in your user folder, and decrypt it. Delete all three files
   when done.

   ```powershell
   age --decrypt -i $HOME\paper-globe-backup.key -o $HOME\restore.dump $HOME\Downloads\DOWNLOADED.dump.age
   scp $HOME\restore.dump root@SERVER_IP:/tmp/
   ```

2. **Server**, in `/opt/paper-globe` as `root`:

   ```sh
   docker compose stop backend
   docker compose exec -T db psql -U geoquiz -d postgres -c 'DROP DATABASE geoquiz' -c 'CREATE DATABASE geoquiz'
   docker compose exec -T db pg_restore -U geoquiz -d geoquiz --exit-on-error < /tmp/restore.dump
   docker compose up -d --wait
   rm /tmp/restore.dump
   ```

3. Everyone has to log in again (login sessions are not in the backup). Accounts deleted
   since the backup are back: look for `POST /api/account/delete` answered 204 in the logs
   since then, and delete those players again if you can tell who they were.
