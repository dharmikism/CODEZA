# Codeza

1v1 competitive coding. Two players at a similar rating get the same problem and race to pass every hidden test. Ranks run from **Z** (lowest) to **A** (highest).

> MVP status: playable end to end locally. See [PROGRESS.md](PROGRESS.md) for what is done and what is next.

![Match room](docs/screenshots/match-room.png)

| Result | Match summary | Profile |
|---|---|---|
| ![Result](docs/screenshots/result.png) | ![Summary](docs/screenshots/summary.png) | ![Profile](docs/screenshots/profile.png) |

*Screenshots are taken by the browser end-to-end test (`npm run e2e:ui`).*

## Quick start

**Requires:** Node 20+ (tested on 24), Docker Desktop (running), Git.

```bash
git clone https://github.com/dharmikism/CODEZA.git codeza
cd codeza
npm install
npm run setup                 # .env from .env.example, Postgres up, sandbox image, migrate, seed 14 problems
npm run dev                   # web on :3000, realtime on :4000
```

**On Windows:** after cloning, double-click `start.bat`. It starts Docker Desktop if needed and, on the first run only, installs packages, builds the sandbox and loads the problems. Then it starts the app and opens http://localhost:3000.

npm 11 may block package install scripts. If `npm install` warns about "install-scripts", run
`npm install-scripts approve prisma @prisma/client @prisma/engines esbuild` and then `npm rebuild`.
The approved list is already in `package.json` under `allowScripts`.

### Or: everything in Docker

```bash
cp .env.example .env
docker compose --profile full up --build      # Postgres + migrate/seed + realtime + web
```

The realtime container mounts `/var/run/docker.sock` so it can start sandbox containers on the host Docker daemon. This works with Docker Desktop on Windows/macOS and on Linux. Use either this **or** `npm run dev`, not both (same ports). Stop it with `docker compose --profile full down`.

### Put it online

[docs/DEPLOY.md](docs/DEPLOY.md) puts Codeza on your own server and domain with HTTPS. It is one command on a fresh Ubuntu server: `deploy/install.sh` sets up Docker, the gVisor sandbox, secrets, the firewall, daily backups and the certificate.

### Play a match against yourself

1. Open http://localhost:3000 in a normal window and sign up (e.g. `alice`).
2. Open a **private/incognito window** (or another browser), since both windows otherwise share one login cookie, and sign up a second account (`bob`).
3. Click **Play → Find match** in both windows. You are matched within a second.
4. Side-by-side windows work: below ~768 px wide the match room switches to **Problem / Code** tabs.
5. Solve the problem in one window: **Run samples** (Ctrl+Enter) is free, **Submit** (Ctrl+Shift+Enter) is judged on all hidden tests.
6. When someone wins, both windows show the result with rating changes. Check **Match summary**, **Profile** and **Leaderboard**. **Ranks** (`/ranks`) explains the Z-to-A ladder.

### Automated checks

```bash
npm test                 # unit tests: Glicko-2, tiers, winner rules, grader, matchmaking, redirect + rate-limit guards
npm run judge:selftest   # sandbox: AC / WA / TLE / MLE / RE / syntax error / no network / fork bomb / output flood
npm run e2e              # headless 2-player match over sockets (needs `npm run dev:realtime`)
npm run e2e:ui           # real browser, 2 windows, full match + screenshots (needs `npm run dev`;
                         # first time: npx playwright install chromium)
npm run e2e:edge         # forfeit, disconnect, timeout draw, tie window (starts its own short-timer server)
npm run load -- 8        # 8 concurrent matches / 16 bots against the running realtime server
```

## How it works

```
 Browser ──HTTP──► apps/web (Next.js)       pages, signup/login, /api/socket-token
    │                    │ Prisma
    └──WebSocket──► apps/realtime (Socket.IO)   queue, match rooms, timer, judging, ratings
                         │ Prisma          │ docker run (one container per submission)
                         ▼                 ▼
                     PostgreSQL       codeza-runner (Python 3.12 sandbox)
```

- **Auth:** bcrypt password hashes and an httpOnly JWT session cookie. The browser exchanges the cookie for a 5-minute token (`/api/socket-token`) that the realtime server verifies with the shared `JWT_SECRET`.
- **Matchmaking:** an in-memory queue in the realtime server. Two players match when their rating gap fits inside both players' search windows. A window starts at ±100 and widens by 50 every 5 seconds.
- **The server is authoritative.** The server holds the countdown, timestamps every submission when it arrives and decides the winner.
- **Winning:**
  - The first submission that passes **all** tests wins, ordered by when the server received it, not when judging finished.
  - If the other player submitted within **2 seconds** of that, the server waits for their verdict. If both are accepted, the lower total CPU time on the tests marked *large* wins.
  - If nobody solves the problem in 15 minutes, the match is a draw.
  - A player who forfeits loses. A player who disconnects for more than 30 seconds loses.
  - After a match either player can ask for a **rematch** from the result dialog. The opponent has 60 seconds to accept; the rematch is a normal rated match on a new problem. Leaving the page, queueing again or declining cancels it.
  - To play someone specific, **Challenge a friend** on /play gives a link. Whoever opens it (after logging in or signing up) can accept, and both players go straight into a normal rated match. A link works for 10 minutes and only while its creator keeps a tab open.
  - A failing sample or custom run underlines the line your Python error points at, and each `line N` in the error output jumps there.
- **Ratings:**
  - Ratings use **Glicko-2**, updated once per match.
  - The rank letter comes from the *conservative* rating, `rating − 2·RD`:
    - **Z:** below 800
    - **Y to B:** 75-point bands
    - **A:** 2600 and up
  - New players (1500 ± 350) start at **Y** and climb as the system gets more confident in their rating.
  - Uncertainty grows while a player is inactive: RD rises by one Glicko-2 rating period per day since their last rated match (capped at 350). An idle player's rank letter and leaderboard position slowly drop until they play again; the rating itself does not change.
- **Sandbox (`runner/`):** each submission runs in a fresh container with these settings:
  - `--network none`
  - read-only root filesystem, plus a tmpfs work directory
  - all capabilities dropped and `no-new-privileges`
  - pid, memory and CPU limits
  - runs as user `nobody`

  Inside the container, `harness.py` runs each test in its own process with CPU, address-space, file-size and output limits.
- **Hidden tests never leave the server.** Players only see "failed on test 7" and the verdict. Error messages are shown only for sample tests and syntax errors.
- **No pasting from outside.** In a match, the editor refuses text pasted or dropped from anywhere else, and the player gets a short notice. Cutting, copying and pasting your own code still works. This is a client-side check, so it keeps honest players honest rather than stopping a determined cheater.
- **Anti-cheat (logging):**
  - The client logs pastes (with character counts), large non-typed inserts, tab switches and window blur/focus. It sends them to the server in batches.
  - The match summary shows an integrity log for each player. Nothing is penalized automatically.

### Why not Judge0?

Judge0's `isolate` sandbox needs cgroup v1, but Docker Desktop on Windows and macOS (and most modern Linux) uses cgroup v2, so Judge0 1.13 typically fails to start there. The judge is behind an `Executor` interface (`packages/judge`). The default `DockerExecutor` works everywhere Docker does. A `Judge0Executor` is included for Linux hosts or a hosted Judge0: set `JUDGE_EXECUTOR=judge0` and `JUDGE0_URL`.

## Repository layout

```
apps/
  web/            Next.js App Router: pages, auth API, socket token
  realtime/       Socket.IO server: matchmaking, match manager, judging, ratings
packages/
  shared/         Glicko-2, tiers, winner rules, socket event types (used by both apps)
  db/             Prisma schema, client, seed script
  judge/          Executor interface, Docker + Judge0 executors, grader, problem validator
problems/         14 seed problems: statement, Python reference, TS oracle + test generator
runner/           Sandbox image (Dockerfile + harness.py)
scripts/          End-to-end tests (sockets, browser, edge cases)
```

### Adding a problem

Create `problems/<slug>/` with these files:
- `problem.md`
- `solution.py` (the reference solution)
- `index.ts`: limits, samples, a deterministic `generate(rng)` for the hidden tests, and an independent `oracle(input)` that computes the expected output

Then register it in `problems/index.ts` and run `npm run db:seed`. The seed refuses the problem unless the Python reference passes every generated test inside 60% of the time limit. Restart the realtime server afterwards: it caches problems in memory.

## Designed for, not built yet: player-written problems

Full design: [docs/authored-mode.md](docs/authored-mode.md).

Each player writes a problem (statement, tests, reference solution) for the opponent. The data model already supports it:

- `MatchPlayer.problemId`: each player has their own problem. In standard mode both share one.
- `Problem.source`, `authorId`, `referenceSolution`, `status` (`DRAFT → VALIDATING → ACCEPTED | REJECTED`), `validationLog`.
- `validateProblem()` in `packages/judge` is the acceptance gate the seed uses today: the author's solution must pass all of its tests.

## Configuration (`.env`)

| Variable | Default | |
|---|---|---|
| `DATABASE_URL` | Postgres on `localhost:5433` | from docker-compose |
| `JWT_SECRET` | dev value | **change for anything public** |
| `NEXT_PUBLIC_REALTIME_URL` | `http://localhost:4000` | where browsers reach Socket.IO |
| `WEB_ORIGIN` | `http://localhost:3000` | CORS for the realtime server |
| `RUNNER_IMAGE` | `codeza-runner:latest` | sandbox image |
| `JUDGE_CONCURRENCY` | `4` | parallel sandbox containers |
| `MATCH_DURATION_SEC` | `900` | 15 minutes |
| `RECONNECT_GRACE_SEC` | `30` | disconnect → loss after this |
| `REMATCH_WINDOW_SEC` | `60` | how long the opponent has to accept a rematch |
| `CHALLENGE_TTL_MIN` | `10` | how long a challenge link works |
| `TRUST_PROXY` | `false` | use `X-Forwarded-For` for rate limits (only behind a proxy) |
| `COOKIE_SECURE` | `false` | `true` when served over HTTPS |
| `ADMIN_USERNAMES` | empty | comma-separated usernames who can open `/admin/integrity` (anti-cheat review queue) |

## Known limitations (MVP)

- **Single realtime process.** Queue and live match state are in memory. If the realtime server restarts, live matches are marked aborted with no rating change. Scaling out needs Redis (queue, presence) and the Socket.IO Redis adapter.
- **Docker startup cost.** Each submission starts a fresh container, which takes about 0.4 s of overhead. A warm worker pool is the next step for scale.
- **Monaco loads from a CDN** (jsDelivr) through `@monaco-editor/react`.
- **Rate limits are in memory** (login, signup, socket events); move them to Redis when running more than one instance.
