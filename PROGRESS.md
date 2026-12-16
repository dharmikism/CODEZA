# Progress log

## Daily practice and launch update

- Added a shared daily challenge with a London midnight reset, local drafts, practice hints, hidden tests, streaks, and an activity calendar.
- Seven of 21 seed problems have UK settings. They include London Fare Cap, Cornwall Coast Walks, Last Train to Edinburgh, Cardiff Choir, Belfast Bike Boats, York Canal Locks and Skye Trail Stewards.
- Added a London skyline on the daily card. Expired challenges preserve the editor and pending verdicts. After a lost connection players can retry as soon as the judge reconnects.
- Added 26 profile banners, a rank preview gallery, global player search, tier filters and shareable leaderboard pages.
- Ranked matches avoid today's daily prompt and favour problems neither player has recently played or solved. Cancelled searches stay cancelled while the server creates other matches.
- Bundled fonts and Monaco locally. Added [archive deployment](docs/DEPLOY.md), checksum generation, readiness checks, backup verification and browser tests. Concurrent signups now enforce case-insensitive name uniqueness in PostgreSQL.
- See the [next release ideas](docs/ROADMAP.md).

## Original build

Built overnight on 2026-12-16 from the approved architecture proposal.

## Decisions made without you (easy to change)

| Question | Default chosen | Where to change |
|---|---|---|
| When does a match end? | The first Accepted submission wins, ordered by when the server *received* it. If the rival submitted within 2 s of that, the server waits for their verdict, and if both are accepted the faster runtime on the large tests wins. If nobody solves it in time, it's a draw. | `packages/shared/src/winner.ts`, `GAME.tieWindowMs` |
| Match length | 15 minutes | `MATCH_DURATION_SEC` in `.env` |
| Code execution | Custom Docker sandbox, with Judge0 as an option | `JUDGE_EXECUTOR=judge0` |
| Disconnects | 30 s grace, then the player who left loses. If both leave, the match is aborted with no rating change. | `RECONNECT_GRACE_SEC` |
| Starting rank | Y (the conservative rating 1500 − 2·350 = 800 falls in the first band above Z) | `packages/shared/src/tiers.ts` |

## Done ✅

- [x] Monorepo with npm workspaces, docker-compose Postgres, Prisma schema (designed for player-written problems)
- [x] Sandbox runner image and harness: CPU, memory, output, pid and network limits; 12/12 self-test cases pass
- [x] Judge package: `Executor` interface, `DockerExecutor`, `Judge0Executor`, grader that never leaks hidden tests, `validateProblem()`
- [x] 14 seed problems (difficulty 1–5) with generated hidden and large tests, an independent TypeScript oracle, and Python reference solutions validated in the sandbox
- [x] Glicko-2 rating, Z–A tiers from the conservative rating, unit tested
- [x] Realtime server:
  - socket auth
  - matchmaking with a widening window
  - server-authoritative timer
  - judging queue
  - winner rules with tie window
  - forfeit, disconnect grace, reconnect
  - draft autosave
  - anti-cheat ingestion
- [x] Web app:
  - signup/login
  - queue page
  - match room: Monaco, countdown, live opponent status (typing / running / judging / verdict / progress), sample runs, submissions, result overlay
  - profile, leaderboard, match summary with integrity log and code
- [x] Tests:
  - unit tests
  - sandbox self-test
  - socket e2e
  - **browser e2e with two separate browser contexts**
  - edge cases: forfeit, disconnect, reconnect, timeout draw, simultaneous solves, rival's wrong answer inside the tie window

## Next up

See the bottom of this file for the live list. Items are checked off as they land.

### Live list

- [x] Fresh-clone check: follow the README from an empty folder (install, setup, migrations on an empty DB)
- [x] Full docker-compose option (`--profile full`); the browser e2e passes against it
- [x] Leaving the match page (client-side navigation) detaches from the match, like closing the tab does
- [x] "Opening the match…" opponent state; tab title shows the countdown, "Match found!" and the result
- [x] Rate limiting: login (30 per IP, 10 per account, per 5 min), signup (20 per IP per hour), anti-cheat batches per socket; run/submit already have cooldowns
- [x] GitHub Actions CI: typecheck, unit tests, sandbox self-test, e2e suites
- [x] Fixed: after signup in production builds, users were sent back to /login (a logged-out prefetch of /play was cached). Login, signup and logout now use a full page load.
- [x] Fixed: the Monaco editor is now uncontrolled, so React re-renders can never rewrite a player's code (this also stopped spurious "large insert" anti-cheat events)
- [x] Custom input runs: a third tab in the output panel runs your code on any stdin (not recorded)
- [x] Rating history chart on the profile (hover/arrow keys for each match)
- [x] Code review pass over the realtime, judge and sandbox code: fixed 7 bugs (double matchmaking race, stray processes exhausting sandbox pids, join/disconnect race, tie-window pending race, unsaved results, semaphore overshoot, JWT secret guard) and 3 minor ones
- [x] Code review pass over the web app: fixed open redirect after login, spoofable X-Forwarded-For (now only with TRUST_PROXY=true), account lockout by strangers, signup race (409), Ctrl+Enter in Monaco, network errors on the auth forms, plus 4 minor ones
- [x] Narrow windows (two side by side): Problem / Code tabs below 768 px instead of a collapsed editor
- [x] Design doc for player-written problems: docs/authored-mode.md
- [x] Realtime server checks Docker and the sandbox image at startup and prints the fix
- [x] Load test (`npm run load -- N`): 8 concurrent matches / 16 players pair correctly and all resolve
- [x] Glicko-2 inactivity: RD grows by one rating period per day since the last rated match (affects rank letter, leaderboard order and matchmaking)
- [x] /ranks page: the Z-to-A ladder with rating ranges, player counts and your position, plus the match and rating rules in plain words
- [x] Nav fits phone screens (no horizontal scroll from 320 px)
- [x] Accessibility in the match room: a screen-reader live region announces verdicts, opponent submissions, connection changes and time checkpoints; the result overlay is a real dialog (focus, Tab trap, Escape). Covered by the browser e2e.
- [x] After a match, the room header shows both players' new letter and rating change
- [x] Problem statements use 10⁹ instead of 10^9
- [x] Unit tests for the web app's redirect guard and rate limiter
- [x] /admin/integrity: anti-cheat review queue across matches (flagged players, most suspicious first), for usernames in ADMIN_USERNAMES; 404 for everyone else
- [x] Rematch: either player asks from the result dialog, the other accepts within 60 s, and both move into a new rated match on a different problem. Declining, leaving or queueing again cancels it. Unit-tested offer book; edge and browser e2e cover accept, decline, expiry and leaving.
- [x] 4 new problems: Signal Peaks (1), Cheapest Network (4), Gig Planner (5), Task Order (5). Difficulty 5 existed in the top matchmaking band but had no problems. Checked against wrong and quadratic solutions in the sandbox.
- [x] Problem picker prefers problems neither player has seen, then the ones seen longest ago, so a rematch never repeats the last problem while there is an alternative
- [x] Python errors point at your code: a failing sample or custom run (or a compile error on submit) underlines the line in the editor, and every "line N" in the error output jumps there. Covered by unit tests and the browser e2e.
- [x] A short chime when a match is found (queue or rematch), for players who switch tabs while waiting; toggle on the play page
- [x] Challenge a friend: "Challenge a friend" on /play gives a link (8-character code, works for 10 minutes, one per player). Whoever opens it sees who sent it and can accept; both go straight into a rated match. Cancelling, a new link, expiry, starting another match or going offline kills the link. Unit-tested; the edge e2e covers accept, own link, reuse, replace, cancel, expiry, queue match and disconnect.
- [x] Switching between log in and sign up keeps the ?next= destination (so a challenge link survives creating an account)
- [x] Simpler look: one neutral grey palette with white primary buttons (no neon accent), plain grey rank badges, sentence-case section labels, a quieter single-column landing page, and an editor theme that matches the page
- [x] `start.bat`: one double-click launch on Windows (starts Docker Desktop if needed; installs, builds the sandbox and seeds on the first run only; opens the browser)
- [x] No pasting from outside the editor during a match: clipboard pastes and drops of outside text are refused with a notice; cut/copy/paste of your own code still works; a paste that skips the clipboard event (right-click menu) is undone. Unit-tested; the browser e2e covers all three paths.
- [x] Ready to go online: `docker-compose.prod.yml` (Caddy with automatic HTTPS, Socket.IO on the same domain, private Postgres with a generated password, daily backups kept 14 days), `deploy/install.sh` (one command on a fresh Ubuntu server: Docker, swap, firewall, gVisor when its sandbox self-test passes, generated secrets; rerun to update), `docs/DEPLOY.md` (step-by-step guide). Production refuses the development JWT secret. /terms and /privacy pages, linked from the home page and signup.
- [x] More personality: hot-orange signature colour (primary actions, you vs. your blue rival), Space Grotesk display headings, a warm glow and dotted grid behind the hero, rank letters on one colour ramp from teal (Z) to gold (A), an animated live-match preview on the landing page, a rank ladder strip and closing call to action, gold/silver/bronze for the top three, recent matches on /play, and a gradient Victory screen. Respects reduced motion. Also removed a developer-only "Is npm run dev running?" message from /play.
