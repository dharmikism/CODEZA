# Put Codeza online

Use a dedicated Ubuntu 24.04 or 22.04 virtual machine with root access. Start with two vCPUs and 4 GB of RAM. The installer adds swap on smaller servers. Codeza needs a Docker host to judge Python submissions, a long-running Socket.IO process for matches, and PostgreSQL for persistent data.

## 1. Set up DNS and networking

Point an A record for your chosen hostname at the server’s public IPv4 address. Use your actual domain and IP in place of `play.example.com` and `203.0.113.10` below. If you publish an AAAA record, it must also point to this server.

Allow SSH and inbound TCP 80 and 443 in the provider firewall. UDP 443 enables HTTP/3. Use an SSH key for the server. The installer enables UFW, allows the active SSH port (22 by default) and opens those web ports. Only Caddy publishes app ports. It handles HTTPS and routes `/socket.io/` to realtime and all other requests to Next.js.

## 2. Pick the source to deploy

### Deploy the supplied archive

Use the supplied `codeza.tar.gz` and `codeza.tar.gz.sha256` files, or download the **codeza-release** artifact from a successful CI run. To build a fresh pair from your own Git checkout, run the following command at the repository root with Node.js 20+, Git and tar installed.

```bash
npm run package:deploy
```

The packager includes changes in the working tree, even new source files that have yet to be committed. It checks the archive contents against an allowlist of project paths. It leaves out local environment files, dependency directories, database dumps, screenshots and build output. Review any new source files for secrets before uploading. Inspect the result with `tar -tzf codeza.tar.gz`.

From your computer, upload the archive and connect to the server.

```bash
scp codeza.tar.gz codeza.tar.gz.sha256 root@203.0.113.10:/root/
ssh root@203.0.113.10
```

On a fresh server, verify the transfer, extract the source and run the included installer. Replace the example domain with the one you pointed at this server.

```bash
cd /root
sha256sum -c codeza.tar.gz.sha256 || exit 1
install -d -m 700 /opt/codeza
tar -xzf /root/codeza.tar.gz -C /opt/codeza
cd /opt/codeza
bash deploy/install.sh --local play.example.com
```

`--local` builds the files next to the installer and skips Git operations. The machine still needs internet access to install packages and pull base images. The installer enables UFW and may restart Docker when installing gVisor. Use a dedicated machine.

### Deploy from GitHub

Use this path once the revision to deploy is on the repository’s default branch. SSH into the server as root, then run the following commands.

```bash
git clone --depth 1 https://github.com/dharmikism/CODEZA.git /opt/codeza
cd /opt/codeza
bash deploy/install.sh play.example.com
```

Install Git with `apt-get update && apt-get install -y git` first if needed. In this mode the installer runs a fast-forward pull on every deployment.

## 3. Check the launch

The installer creates a private `/opt/codeza/.env` with generated database and JWT secrets, builds the app and runner, and tests the sandbox. It tries gVisor first on a new host. If that fails, it tests Docker’s default runtime. Deployment stops if the selected runtime fails the test. Check `grep '^RUNNER_RUNTIME=' /opt/codeza/.env` to see which runtime is active. The value `runsc` means gVisor and an empty value means Docker’s default.

Compose applies migrations and validates the seeded problems before starting the apps. Caddy waits for both containers to pass their health checks. The installer reports success once HTTPS reaches a web instance with usable problem data and completes a Socket.IO handshake.

To diagnose a failed launch, run these checks from the server.

```bash
cd /opt/codeza
docker compose -f docker-compose.prod.yml ps -a
docker compose -f docker-compose.prod.yml logs --tail 100 migrate web realtime caddy
curl -fsS https://play.example.com/api/health
curl -fsS 'https://play.example.com/socket.io/?EIO=4&transport=polling'
```

Expect `{"ok":true}` from the first URL and a response containing a session ID (`sid`) from the second. The health endpoint returns HTTP 503 if the database or seeded problems are unavailable. Check DNS, port access and Caddy logs for certificate issues.

## 4. Set up contact and optional moderation

Create your account in the browser first. Confirm you can log in again with the account you own. Assigning an unclaimed username as an admin would grant access to whoever registers it.

Edit `/opt/codeza/.env`. Set `CONTACT_EMAIL` to the public support address for the Terms and Privacy pages. Leave `ADMIN_USERNAMES` empty unless you want moderation access, then set it only to confirmed usernames separated by commas. Recreate just the web service to apply these changes.

```bash
cd /opt/codeza
docker compose -f docker-compose.prod.yml up -d --no-deps web
```

Test a daily challenge, start a match with a second account in a private window and check that both players see the result. Search for the second player on the leaderboard and open their profile. A moderator can inspect `/admin/integrity`.

## Updates and maintenance

**Updating realtime ends active matches.** Use a quiet time and copy the latest backup off the server first. Preserve `.env`, the `backups` directory and the Docker volumes across releases.

Before upgrading an older installation to this release, check for usernames that differ only in capitalisation. The new uniqueness constraint will reject duplicates. From the running production checkout, run this read-only query and resolve any returned names with their owners before upgrading.

```bash
docker compose -f docker-compose.prod.yml exec -T postgres psql -U codeza -d codeza \
  -c 'SELECT lower(username), count(*) FROM "User" GROUP BY lower(username) HAVING count(*) > 1'
```

- For an archive deployment, upload the updated archive and checksum. Verify and extract it into `/opt/codeza` as above and run `bash deploy/install.sh --local play.example.com` from there. Check for obsolete source files if the new revision removes or renames files.
- For a Git deployment, run `cd /opt/codeza && bash deploy/install.sh play.example.com`.
- To follow logs, run `docker compose -f docker-compose.prod.yml logs -f --tail 100` in `/opt/codeza`.
- To stop the site and retain volumes, run `docker compose -f docker-compose.prod.yml down` in that directory. Avoid `down -v`, which removes the database volume.
- Keep the OS patched. Keep `.env` and database dumps private. Only the migration job and realtime service have access to the Docker socket. Treat shell access to either as privileged access to the host.
- Keep one realtime process because the matchmaking queue and active rooms live in memory. `JUDGE_CONCURRENCY` limits simultaneous sandboxes and defaults to the CPU count. Monitor memory and queue delays when increasing it.

## Backups and recovery checks

The backup service writes compressed PostgreSQL dumps to `/opt/codeza/backups` once a day. It verifies the compressed file before replacing a dump, retries after failure and removes dumps older than 14 days after a successful backup. A server failure can still destroy every local copy. Copy backups off the machine regularly.

```bash
scp -r root@203.0.113.10:/opt/codeza/backups ./codeza-backups
```

To test a restore, import a chosen dump into a new scratch database on the server. Pick an unused database name. The commands below leave the live database untouched.

```bash
cd /opt/codeza
set -eo pipefail
dump=backups/codeza-2026-12-16.sql.gz
gzip -t "$dump"
docker compose -f docker-compose.prod.yml exec -T postgres createdb -U codeza restore_check
gzip -dc "$dump" | docker compose -f docker-compose.prod.yml exec -T postgres psql -U codeza -d restore_check -v ON_ERROR_STOP=1 --single-transaction
docker compose -f docker-compose.prod.yml exec -T postgres psql -U codeza -d restore_check -c 'SELECT count(*) FROM "User";'
```

After verifying the data, remove only the scratch database with `docker compose -f docker-compose.prod.yml exec -T postgres dropdb -U codeza restore_check`.
