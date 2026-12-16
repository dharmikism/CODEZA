#!/usr/bin/env bash
# Puts Codeza online on a fresh Ubuntu 22.04 or 24.04 server, with HTTPS.
#
# First point your domain's DNS (an A record) at the server's IP address, then, as root:
#
#   curl -fsSL https://raw.githubusercontent.com/dharmikism/CODEZA/main/deploy/install.sh | bash -s -- your-domain.com
#
# To deploy the source already on this server without fetching from GitHub:
#   bash deploy/install.sh --local your-domain.com
#
# Grant admin access only after signing up. See docs/DEPLOY.md.
set -euo pipefail

DIR="${CODEZA_DIR:-/opt/codeza}"
REPO="${CODEZA_REPO:-https://github.com/dharmikism/CODEZA.git}"
COMPOSE=(docker compose -f docker-compose.prod.yml)

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[31mError: %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || die "run this as root (for example: sudo -i, then the command again)"
local_source=false
if [[ "${1:-}" == --local ]]; then
  local_source=true
  DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  [[ -f "$DIR/docker-compose.prod.yml" ]] || die "Extract the full Codeza archive before running --local."
  shift
fi
[[ $# -eq 1 ]] || die "usage: install.sh [--local] <domain>. Set ADMIN_USERNAMES in .env after signing up."
DOMAIN="${1,,}"
[[ $DOMAIN =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$ && ${#DOMAIN} -le 253 ]] ||
  die "Give the bare domain, like play.example.com (no https://, no slashes)."

say "System packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq git curl wget ca-certificates openssl ufw >/dev/null
if ! command -v docker >/dev/null; then
  say "Docker"
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker >/dev/null
docker compose version >/dev/null || die "Install the Docker Compose plugin and run this installer again."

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
if [[ "$local_source" == true ]]; then
  echo "Deploying the source in $DIR."
elif [ -d "$DIR/.git" ]; then
  git -C "$DIR" pull --ff-only
else
  git clone --depth 1 "$REPO" "$DIR"
fi
cd "$DIR"

say "Settings"
if [ ! -f .env ]; then
  install -m 600 /dev/null .env
  cat > .env <<EOF
# Codeza production settings. Secrets were generated on this server; keep this file private.
DOMAIN=$DOMAIN
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 48)
# Only add usernames after you have created and verified those accounts.
ADMIN_USERNAMES=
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
  echo "Wrote $DIR/.env with new secrets."
else
  grep -q '^DOMAIN=' .env && grep -q '^POSTGRES_PASSWORD=.' .env ||
    die "Expected production settings in $DIR/.env. Use a clean source archive without a development .env."
  sed -i "s/^DOMAIN=.*/DOMAIN=$DOMAIN/" .env
  chmod 600 .env
  echo "Kept the existing $DIR/.env."
fi
install -d -m 700 backups
"${COMPOSE[@]}" config --quiet

# gVisor runs each submission under its own kernel, a second wall around strangers' code.
if ! command -v runsc >/dev/null; then
  say "gVisor sandbox runtime"
  # The conditional subshell disables errexit. Chain explicitly so a failed
  # download or checksum can never reach the install step.
  (
    url="https://storage.googleapis.com/gvisor/releases/release/latest/$(uname -m)" &&
    tmp="$(mktemp -d)" &&
    cd "$tmp" &&
    wget -q "${url}/runsc" "${url}/runsc.sha512" "${url}/containerd-shim-runsc-v1" "${url}/containerd-shim-runsc-v1.sha512" &&
    sha512sum -c runsc.sha512 containerd-shim-runsc-v1.sha512 &&
    chmod a+rx runsc containerd-shim-runsc-v1 &&
    mv runsc containerd-shim-runsc-v1 /usr/local/bin &&
    /usr/local/bin/runsc install &&
    systemctl restart docker
  ) || echo "gVisor could not be installed; submissions will use Docker's default runtime."
fi

say "Building (the first time takes several minutes)"
"${COMPOSE[@]}" build

say "Checking the sandbox"
check_runner() {
  "${COMPOSE[@]}" run -T --rm --no-deps "$@" realtime npm run selftest -w @codeza/judge </dev/null
}
if command -v runsc >/dev/null && grep -qx 'RUNNER_RUNTIME=' .env && check_runner -e RUNNER_RUNTIME=runsc; then
  sed -i 's/^RUNNER_RUNTIME=.*/RUNNER_RUNTIME=runsc/' .env
  echo "Submissions will run under gVisor."
else
  if grep -qx 'RUNNER_RUNTIME=' .env; then
    echo "gVisor unavailable or failed its checks. Testing the default Docker runtime."
  fi
  check_runner || die "Sandbox self-test failed. Check Docker and RUNNER_RUNTIME before deploying."
fi

say "Firewall (SSH, HTTP, HTTPS only)"
ssh_port=22
if [[ ${SSH_CONNECTION:-} =~ [[:space:]]([0-9]+)$ ]]; then ssh_port="${BASH_REMATCH[1]}"; fi
ufw allow "$ssh_port/tcp" >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw allow 443/udp >/dev/null
ufw --force enable >/dev/null

say "Starting"
"${COMPOSE[@]}" up -d

say "Checking HTTPS, seeded problems and Socket.IO at https://$DOMAIN"
deadline=$((SECONDS + 300))
while ((SECONDS < deadline)); do
  if curl --max-time 8 -fsS "https://$DOMAIN/api/health" | grep -Fq '"ok":true' &&
     curl --max-time 8 -fsS "https://$DOMAIN/socket.io/?EIO=4&transport=polling" | grep -Fq '"sid":'; then
    printf '\n\033[32mCodeza is live at https://%s\033[0m\n' "$DOMAIN"
    echo "Logs:    cd $DIR && docker compose -f docker-compose.prod.yml logs -f"
    echo "Admin:   sign up first, then set ADMIN_USERNAMES and CONTACT_EMAIL in $DIR/.env"
    echo "Backups: $DIR/backups (daily, kept 14 days). Copy them off this server now and then."
    exit 0
  fi
  sleep 5
done
die "Readiness checks timed out. Check DNS and run: cd $DIR && docker compose -f docker-compose.prod.yml logs --tail 100 caddy web realtime migrate"
