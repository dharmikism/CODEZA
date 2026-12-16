# Putting Codeza online

This puts Codeza on its own server at your own domain, with HTTPS, in about 20 minutes. You need two things you pay for yourself:

| What | Why | Typical cost |
|---|---|---|
| A Linux server (a "VPS") with **Ubuntu 24.04**, 2 CPUs and 4 GB of memory | Runs the site and every player's code | about $5–25 a month |
| A domain name, like `codeza.gg` | The address people type | about $10–40 a year |

Any VPS provider works: Hetzner, DigitalOcean, Vultr, Linode, OVH and others. The server must be a real virtual machine with root access, because Codeza starts a sandboxed Docker container for every submission. Platforms like Vercel, Netlify or Heroku cannot do that.

## 1. Create the server

At your VPS provider, create a server:

- **Image:** Ubuntu 24.04 (22.04 also works)
- **Size:** 2 vCPU and 4 GB RAM to start. 2 GB works for a small launch: the installer adds swap.
- **Login:** add your SSH key if you have one, or use the root password the provider gives you.

Write down the server's **public IPv4 address**, for example `203.0.113.10`.

## 2. Point your domain at the server

In your domain registrar's DNS settings, add one record:

| Type | Name | Value |
|---|---|---|
| A | `@` (the bare domain) or a subdomain such as `play` | the server's IPv4 address |

Changes usually reach the internet within minutes, sometimes an hour or two.

## 3. Run the installer

Open a terminal on your computer. On Windows, PowerShell works. Log in to the server:

```bash
ssh root@203.0.113.10
```

Then run this, with your domain and the username you will sign up with (that username gets the anti-cheat review page):

```bash
curl -fsSL https://raw.githubusercontent.com/dharmikism/CODEZA/main/deploy/install.sh | bash -s -- codeza.gg yourname
```

The installer:

- installs Docker and the gVisor sandbox;
- downloads Codeza into `/opt/codeza` and builds it;
- generates the database password and session secret;
- opens only ports 22 (SSH), 80 and 443 in the firewall;
- starts everything and gets the HTTPS certificate.

The first run takes 5–15 minutes. It ends with **Codeza is live at https://codeza.gg**.

## 4. Finish setting up

1. Open your site, sign up with the username you gave the installer, and play a test match against a second account (a private window works).
2. Set a contact address for account and data requests. It appears on the Terms and Privacy pages:

   ```bash
   nano /opt/codeza/.env          # fill in CONTACT_EMAIL=you@example.com, save with Ctrl+O, Enter, Ctrl+X
   ```

   Then run the install command again to apply it.

## Everyday tasks

All commands run on the server.

| Task | Command |
|---|---|
| Update to the latest code | run the install command again |
| See the logs | `cd /opt/codeza && docker compose -f docker-compose.prod.yml logs -f --tail 100` |
| Restart everything | `cd /opt/codeza && docker compose -f docker-compose.prod.yml restart` |
| Stop the site | `cd /opt/codeza && docker compose -f docker-compose.prod.yml down` (your data is kept) |
| Review flagged matches | open `https://your-domain/admin/integrity` while logged in as the admin username |

**Updating ends matches in progress.** Live matches are kept in memory, so update at a quiet time.

## Backups

The database is dumped every day into `/opt/codeza/backups`, and dumps older than 14 days are deleted. Those files live on the same server, so copy them somewhere else now and then. From your own computer:

```bash
scp -r root@203.0.113.10:/opt/codeza/backups ./codeza-backups
```

To restore a dump onto the server:

```bash
cd /opt/codeza
gunzip -c backups/codeza-2026-12-16.sql.gz | docker compose -f docker-compose.prod.yml exec -T postgres psql -U codeza codeza
```

## How much traffic one server handles

- **Pages and live matches** are light: they need little more than a message every few seconds per player.
- **Judging is the limit.** Each submission runs in its own container, and `JUDGE_CONCURRENCY` of them (the number of CPUs by default) run at the same time; the rest wait in line. A submission usually takes a few seconds, so expect short waits once many players submit at the same moment. A bigger server is the fix: change its size at your provider, set `JUDGE_CONCURRENCY` in `/opt/codeza/.env` to the new CPU count, and run the install command again.

## Security notes

- Every submission runs with no network access, a read-only file system, no Linux capabilities, as an unprivileged user, and with CPU, memory and process limits. With gVisor (`RUNNER_RUNTIME=runsc` in `.env`), it also runs under its own kernel. The installer turns gVisor on only after the sandbox self-test passes under it.
- `/opt/codeza/.env` holds the secrets. Don't share it or commit it.
- Keep the server patched: `apt update && apt upgrade`, then reboot now and then.
- For stronger SSH, log in with a key and turn off password login.
