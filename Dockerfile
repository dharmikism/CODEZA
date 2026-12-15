# One image for the web app, the realtime server and the one-shot migrate/seed job.
# Used by `docker compose --profile full up --build`.
FROM node:22-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Docker CLI only: the realtime server starts sandbox containers on the host daemon
# through the mounted /var/run/docker.sock.
COPY --from=docker:27-cli /usr/local/bin/docker /usr/local/bin/docker

WORKDIR /app
COPY . .
RUN npm ci --no-audit --no-fund \
 && NEXT_TELEMETRY_DISABLED=1 npm run build -w @codeza/web

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1
