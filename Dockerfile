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
# Reuse dependency installation across code-only updates. The db workspace runs
# prisma generate during postinstall, so it needs the schema at this point.
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/realtime/package.json apps/realtime/
COPY packages/db/package.json packages/db/
COPY packages/db/prisma/schema.prisma packages/db/prisma/
COPY packages/shared/package.json packages/shared/
COPY packages/judge/package.json packages/judge/
COPY problems/package.json problems/
COPY scripts/package.json scripts/
RUN npm ci --no-audit --no-fund

COPY . .
# Where browsers reach Socket.IO. Baked into the web bundle at build time.
# Empty = same domain as the site (production, where Caddy proxies /socket.io to the realtime server).
ARG NEXT_PUBLIC_REALTIME_URL=http://localhost:4000
ENV NEXT_PUBLIC_REALTIME_URL=$NEXT_PUBLIC_REALTIME_URL
RUN NEXT_TELEMETRY_DISABLED=1 npm run build -w @codeza/web \
 && mkdir -p apps/web/.next/cache \
 && chown -R node:node apps/web/.next/cache

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1
