#!/usr/bin/env bash
# Puts Codeza online on a fresh Ubuntu 22.04 or 24.04 server, with HTTPS.
#
# First point your domain's DNS (an A record) at the server's IP address, then, as root:
#
#   curl -fsSL https://raw.githubusercontent.com/dharmikism/CODEZA/main/deploy/install.sh | bash -s -- your-domain.com your-username
#
# The second argument is optional: that username (once you sign up with it) can open
# /admin/integrity, the anti-cheat review page.
#
# Run the same command again at any time to update to the latest code. Your data, secrets
# and settings are kept.
set -euo pipefail

DOMAIN="${1:-}"
ADMIN="${2:-}"
DIR="${CODEZA_DIR:-/opt/codeza}"
REPO="${CODEZA_REPO:-https://github.com/dharmikism/CODEZA.git}"
COMPOSE=(docker compose -f docker-compose.prod.yml)

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[31mError: %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || die "run this as root (for example: sudo -i, then the command again)"
[ -n "$DOMAIN" ] || die "usage: install.sh <domain> [admin-username]"
case "$DOMAIN" in http*|*/*) die "give the bare domain, like play.example.com (no https://, no slashes)";; esac

say "System packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq git curl wget ca-certificates openssl ufw >/dev/null
if ! command -v docker >/dev/null; then
  say "Docker"
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker >/dev/null

# Building the web app needs about 2 GB of memory; small servers get swap.
if [ ! -f /swapfile ] && [ "$(awk '/MemTotal/ {print $2}' /proc/meminfo)" -lt 3500000 ]; then
  say "Swap (2 GB)"
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

say "Code"
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" pull --ff-only
else
  git clone --depth 1 "$REPO" "$DIR"
fi
cd "$DIR"

say "Settings"
if [ ! -f .env ]; then
  cat > .env <<EOF
# Codeza production settings. Secrets were generated on this server; keep this file private.
DOMAIN=$DOMAIN
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 48)
ADMIN_USERNAMES=$ADMIN
# Shown on /terms and /privacy for account and data requests. Set it, then run the install command again.
CONTACT_EMAIL=

# Sandbox: runsc (gVisor) if this script found it working, otherwise Docker's default.
RUNNER_RUNTIME=
RUNNER_IMAGE=codeza-runner:latest
# Submissions judged at the same time; the rest wait in line.
JUDGE_CONCURRENCY=$(nproc)

MATCH_DURATION_SEC=900
RECONNECT_GRACE_SEC=30
REMATCH_WINDOW_SEC=60
CHALLENGE_TTL_MIN=10
EOF
  chmod 600 .env
  echo "Wrote $DIR/.env with new secrets."
else
  sed -i "s/^DOMAIN=.*/DOMAIN=$DOMAIN/" .env
  if [ -n "$ADMIN" ]; then sed -i "s/^ADMIN_USERNAMES=.*/ADMIN_USERNAMES=$ADMIN/" .env; fi
  echo "Kept the existing $DIR/.env."
fi

# gVisor runs each submission under its own kernel, a second wall around strangers' code.
if ! command -v runsc >/dev/null; then
  say "gVisor sandbox runtime"
  (
    set -e
    arch="$(uname -m)"
    url="https://storage.googleapis.com/gvisor/releases/release/latest/${arch}"
    tmp="$(mktemp -d)"
    cd "$tmp"
    wget -q "${url}/runsc" "${url}/runsc.sha512" "${url}/containerd-shim-runsc-v1" "${url}/containerd-shim-runsc-v1.sha512"
    sha512sum -c runsc.sha512 containerd-shim-runsc-v1.sha512
    chmod a+rx runsc containerd-shim-runsc-v1
    mv runsc containerd-shim-runsc-v1 /usr/local/bin
    /usr/local/bin/runsc install
    systemctl restart docker
  ) || echo "gVisor could not be installed; submissions will use Docker's default runtime."
fi

say "Building (the first time takes several minutes)"
"${COMPOSE[@]}" build

if command -v runsc >/dev/null && ! grep -q '^RUNNER_RUNTIME=runsc' .env; then
  say "Checking the sandbox under gVisor"
  if "${COMPOSE[@]}" run --rm --no-deps -e RUNNER_RUNTIME=runsc realtime npm run selftest -w @codeza/judge; then
    sed -i 's/^RUNNER_RUNTIME=.*/RUNNER_RUNTIME=runsc/' .env
    echo "Submissions will run under gVisor."
  else
    echo "The sandbox self-test failed under gVisor; submissions will use Docker's default runtime."
  fi
fi

say "Firewall (SSH, HTTP, HTTPS only)"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw allow 443/udp >/dev/null
ufw --force enable >/dev/null

say "Starting"
"${COMPOSE[@]}" up -d --remove-orphans
docker image prune -f >/dev/null

say "Waiting for https://$DOMAIN"
for _ in $(seq 1 60); do
  if curl -fsS -o /dev/null "https://$DOMAIN"; then
    printf '\n\033[32mCodeza is live at https://%s\033[0m\n' "$DOMAIN"
    echo "Logs:    cd $DIR && docker compose -f docker-compose.prod.yml logs -f"
    echo "Update:  run the install command again"
    echo "Backups: $DIR/backups (daily, kept 14 days). Copy them off this server now and then."
    exit 0
  fi
  sleep 5
done
echo
echo "The app is running, but https://$DOMAIN does not answer yet. Usually the DNS record has not"
echo "reached this server's IP yet. Caddy keeps trying to get the certificate; check with:"
echo "  cd $DIR && docker compose -f docker-compose.prod.yml logs caddy"
