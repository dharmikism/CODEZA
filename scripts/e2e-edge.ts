/**
 * Edge cases, run against a dedicated realtime server with short timers:
 * forfeit, disconnect, reconnect within grace, timeout draw, near-simultaneous solves.
 *
 *   npm run e2e:edge     (needs Postgres + the runner image; starts its own server on :4100)
 */
import { spawn, type ChildProcess } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ChallengeDTO, ChallengeInfoDTO, MatchResultDTO, MatchStateDTO, RematchStatusDTO, SubmissionDTO } from "@codeza/shared";
import { bot, call, check, cleanupBots, connect, once, prisma, sleep, type BotSocket } from "./lib";

const PORT = 4100;
const URL = `http://localhost:${PORT}`;
const DURATION_SEC = 8;
const GRACE_SEC = 3;
const REMATCH_SEC = 4;
const CHALLENGE_SEC = 3;
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

async function startServer(): Promise<ChildProcess> {
  const child = spawn(process.execPath, ["--import", "tsx", "apps/realtime/src/index.ts"], {
    cwd: root,
    env: { ...process.env, REALTIME_PORT: String(PORT), MATCH_DURATION_SEC: String(DURATION_SEC), RECONNECT_GRACE_SEC: String(GRACE_SEC), REMATCH_WINDOW_SEC: String(REMATCH_SEC), CHALLENGE_TTL_MIN: String(CHALLENGE_SEC / 60), REALTIME_RECOVER: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout!.on("data", (d) => process.env.VERBOSE && process.stdout.write(`  [server] ${d}`));
  child.stderr!.on("data", (d) => process.stdout.write(`  [server:err] ${d}`));
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${URL}/health`);
      if (r.ok) return child;
    } catch {}
    await sleep(500);
  }
  child.kill();
  throw new Error("test realtime server did not start");
}

let n = 0;
async function pair(label: string) {
  const tag = `${label}_${Date.now().toString(36).slice(-4)}${n++}`;
  const [a, b] = await Promise.all([bot(`edge_a_${tag}`), bot(`edge_b_${tag}`)]);
  const [sa, sb] = await Promise.all([connect(URL, a), connect(URL, b)]);
  const fa = once<{ matchId: string }>(sa, "match:found");
  const fb = once<{ matchId: string }>(sb, "match:found");
  await call((ack) => sa.emit("queue:join", ack as never));
  await call((ack) => sb.emit("queue:join", ack as never));
  const [{ matchId }] = await Promise.all([fa, fb]);
  const state = await call<MatchStateDTO>((ack) => sa.emit("match:join", matchId, ack as never));
  await call<MatchStateDTO>((ack) => sb.emit("match:join", matchId, ack as never));
  const problem = await prisma.problem.findUniqueOrThrow({ where: { slug: state.problem.slug } });
  return { a, b, sa, sb, matchId, reference: problem.referenceSolution! };
}

const close = (...ss: BotSocket[]) => ss.forEach((s) => s.close());

async function forfeit() {
  console.log("\n— forfeit");
  const { a, b, sa, sb, matchId } = await pair("ff");
  const end = once<MatchResultDTO>(sb, "match:end");
  await call((ack) => sa.emit("match:forfeit", matchId, ack as never));
  const r = await end;
  check(r.winnerId === b.id && r.endReason === "FORFEIT", "forfeiting player loses");
  const lost = r.players.find((p) => p.userId === a.id)!;
  check(lost.ratingAfter < lost.ratingBefore, "forfeit costs rating");
  close(sa, sb);
}

async function disconnect() {
  console.log("\n— disconnect beyond grace");
  const { a, sa, sb } = await pair("dc");
  const end = once<MatchResultDTO>(sa, "match:end", () => true, (GRACE_SEC + 5) * 1000);
  const offline = once<{ connected: boolean }>(sa, "match:opponent", (s) => !s.connected);
  const t0 = Date.now();
  sb.close();
  await offline;
  check(true, "opponent sees the disconnect");
  const r = await end;
  const waited = (Date.now() - t0) / 1000;
  check(r.winnerId === a.id && r.endReason === "DISCONNECT", `remaining player wins after ${waited.toFixed(1)}s`);
  check(waited >= GRACE_SEC - 0.5, "grace period respected");
  close(sa);
}

async function reconnect() {
  console.log("\n— reconnect within grace");
  const { b, sa, sb, matchId } = await pair("rc");
  let ended = false;
  sa.on("match:end", () => (ended = true));
  sb.close();
  await sleep(1000);
  const sb2 = await connect(URL, b);
  const st = await call<MatchStateDTO>((ack) => sb2.emit("match:join", matchId, ack as never));
  check(st.status === "ACTIVE", "rejoined the live match");
  await sleep((GRACE_SEC + 1) * 1000);
  check(!ended, "match continues after reconnecting");
  const end = once<MatchResultDTO>(sb2, "match:end");
  await call((ack) => sa.emit("match:forfeit", matchId, ack as never));
  await end;
  close(sa, sb2);
}

async function timeout() {
  console.log("\n— timeout draw");
  const { a, b, sa, sb, matchId } = await pair("to");
  // A wrong submission keeps it interesting but must not decide anything.
  await call((ack) => sa.emit("match:submit", { matchId, code: "print(-1)" }, ack as never));
  const r = await once<MatchResultDTO>(sb, "match:end", () => true, (DURATION_SEC + 10) * 1000);
  check(r.winnerId === null && r.endReason === "TIMEOUT", "nobody solved: draw on timeout");
  const pa = r.players.find((p) => p.userId === a.id)!;
  check(Math.abs(pa.ratingAfter - pa.ratingBefore) < 1, "equal players: draw barely moves ratings");
  const [ua, ub] = await Promise.all([prisma.user.findUniqueOrThrow({ where: { id: a.id } }), prisma.user.findUniqueOrThrow({ where: { id: b.id } })]);
  check(ua.draws === 1 && ub.draws === 1, "draw recorded for both");
  const late = await call<SubmissionDTO>((ack) => sb.emit("match:submit", { matchId, code: "print(1)" }, ack as never)).catch((e: Error) => e);
  check(late instanceof Error, `submission after the end is refused (${(late as Error).message})`);
  close(sa, sb);
}

async function simultaneous() {
  console.log("\n— near-simultaneous solves");
  const { sa, sb, matchId, reference } = await pair("tie");
  const end = once<MatchResultDTO>(sa, "match:end");
  await Promise.all([
    call((ack) => sa.emit("match:submit", { matchId, code: reference }, ack as never)),
    call((ack) => sb.emit("match:submit", { matchId, code: reference + "\n# same\n" }, ack as never)),
  ]);
  const r = await end;
  check(r.players.every((p) => p.solvedAt !== null), "server waited for both verdicts inside the tie window");
  check(["SOLVED", "TIEBREAK_RUNTIME", "DRAW"].includes(r.endReason), `decided by ${r.endReason}${r.winnerId ? "" : " (dead heat)"}`);
  const times = r.players.map((p) => `${p.username.slice(0, 8)}: ${p.largeRuntimeMs} ms`).join(", ");
  console.log(`  large-test runtimes: ${times}`);
  close(sa, sb);
}

async function lateWrongInsideWindow() {
  console.log("\n— opponent's wrong answer inside the tie window");
  const { a, sa, sb, matchId, reference } = await pair("lw");
  const end = once<MatchResultDTO>(sa, "match:end");
  await call((ack) => sa.emit("match:submit", { matchId, code: reference }, ack as never));
  await sleep(300);
  await call((ack) => sb.emit("match:submit", { matchId, code: "print(0)" }, ack as never));
  const r = await end;
  check(r.winnerId === a.id && r.endReason === "SOLVED", "first accepted wins once the rival's verdict is in");
  close(sa, sb);
}

/** Plays a match to its end by forfeit (A wins) and returns the pair, still on the match page. */
async function finished(label: string) {
  const pr = await pair(label);
  const ends = [once<MatchResultDTO>(pr.sa, "match:end"), once<MatchResultDTO>(pr.sb, "match:end")];
  await call((ack) => pr.sb.emit("match:forfeit", pr.matchId, ack as never));
  await Promise.all(ends);
  return pr;
}

const rematchFor = (s: BotSocket, matchId: string, state: RematchStatusDTO["state"]) =>
  once<RematchStatusDTO>(s, "match:rematch", (r) => r.matchId === matchId && r.state === state, 10_000);

async function rematchAccepted() {
  console.log("\n— rematch: both agree");
  const { a, b, sa, sb, matchId } = await finished("rm");
  const offered = rematchFor(sb, matchId, "offered");
  const waiting = await call<RematchStatusDTO>((ack) => sa.emit("match:rematch", matchId, ack as never));
  check(waiting.state === "waiting" && !!waiting.expiresAt, "the first request waits for the opponent");
  await offered;
  check(true, "the opponent is offered the rematch");
  const fa = once<{ matchId: string }>(sa, "match:found", (f) => f.matchId !== matchId);
  const fb = once<{ matchId: string }>(sb, "match:found", (f) => f.matchId !== matchId);
  const started = await call<RematchStatusDTO>((ack) => sb.emit("match:rematch", matchId, ack as never));
  const [na, nb] = await Promise.all([fa, fb]);
  check(started.state === "starting" && na.matchId === nb.matchId, "accepting starts one new match for both");
  const next = await prisma.match.findUniqueOrThrow({ where: { id: na.matchId }, include: { players: true } });
  const old = await prisma.match.findUniqueOrThrow({ where: { id: matchId }, include: { players: true } });
  check(
    next.status === "ACTIVE" && next.players.every((p) => [a.id, b.id].includes(p.userId)) && next.players[0].problemId !== old.players[0].problemId,
    "the rematch is a live match between the same players on a different problem",
  );
  check(
    next.players.find((p) => p.userId === b.id)!.ratingBefore === old.players.find((p) => p.userId === b.id)!.ratingAfter,
    "the rematch starts from the ratings the first match produced",
  );
  const again = await call((ack) => sa.emit("match:rematch", matchId, ack as never)).then(() => "ok", (e: Error) => e.message);
  check(again !== "ok", `a second rematch of the same match is refused (${again})`);
  const end = once<MatchResultDTO>(sa, "match:end");
  await call((ack) => sa.emit("match:forfeit", na.matchId, ack as never));
  await end;
  close(sa, sb);
}

async function rematchDeclined() {
  console.log("\n— rematch: declined, then expired");
  const { sa, sb, matchId } = await finished("rd");
  await call((ack) => sa.emit("match:rematch", matchId, ack as never));
  const closedA = rematchFor(sa, matchId, "closed");
  sb.emit("match:rematch-decline", matchId);
  const c = await closedA;
  check(c.reason === "declined", "declining closes the offer for the asker");
  const after = await call((ack) => sb.emit("match:rematch", matchId, ack as never)).then(() => "ok", (e: Error) => e.message);
  check(after !== "ok", "a declined offer cannot be accepted");
  close(sa, sb);

  const second = await finished("rx");
  await call((ack) => second.sa.emit("match:rematch", second.matchId, ack as never));
  const expired = await rematchFor(second.sb, second.matchId, "closed");
  check(expired.reason === "expired", `an unanswered offer expires after ${REMATCH_SEC} s`);
  close(second.sa, second.sb);
}

async function rematchLeft() {
  console.log("\n— rematch: opponent leaves the page, or queues again");
  const { sa, sb, matchId } = await finished("rl");
  await call((ack) => sa.emit("match:rematch", matchId, ack as never));
  const closedA = rematchFor(sa, matchId, "closed");
  sb.emit("match:leave", matchId);
  check((await closedA).reason === "left", "leaving the match page withdraws from the rematch");
  close(sa, sb);

  const q = await finished("rq");
  await call((ack) => q.sa.emit("match:rematch", q.matchId, ack as never));
  const closedQ = rematchFor(q.sa, q.matchId, "closed");
  await call((ack) => q.sb.emit("queue:join", ack as never));
  check((await closedQ).reason === "left", "queueing for a new opponent withdraws from the rematch");
  await call((ack) => q.sb.emit("queue:leave", ack as never));
  close(q.sa, q.sb);
}

const refused = (p: Promise<unknown>) => p.then(() => "ok", (e: Error) => e.message);

async function challengeAccepted() {
  console.log("\n— challenge link: a friend accepts");
  const tag = Date.now().toString(36).slice(-4);
  const [a, b, c] = await Promise.all([bot(`edge_ca_${tag}`), bot(`edge_cb_${tag}`), bot(`edge_cc_${tag}`)]);
  const [sa, sb, sc] = await Promise.all([connect(URL, a), connect(URL, b), connect(URL, c)]);
  const link = await call<ChallengeDTO>((ack) => sa.emit("challenge:create", ack as never));
  check(/^[2-9A-Z]{8}$/.test(link.code) && link.state === "open", `creating a challenge returns a code (${link.code})`);
  const seen = await call<ChallengeInfoDTO>((ack) => sb.emit("challenge:peek", link.code.toLowerCase(), ack as never));
  check(seen.from === a.username && !seen.own && !!seen.tier, "a friend sees who sent it (codes ignore case)");
  const mine = await call<ChallengeInfoDTO>((ack) => sa.emit("challenge:peek", link.code, ack as never));
  check(mine.own, "the creator sees it as their own");
  const self = await refused(call((ack) => sa.emit("challenge:accept", link.code, ack as never)));
  check(/own challenge/.test(self), `the creator cannot accept their own link (${self})`);

  const fa = once<{ matchId: string }>(sa, "match:found");
  const fb = once<{ matchId: string }>(sb, "match:found");
  const accepted = await call<{ matchId: string }>((ack) => sb.emit("challenge:accept", link.code, ack as never));
  const [na, nb] = await Promise.all([fa, fb]);
  check(na.matchId === accepted.matchId && nb.matchId === accepted.matchId, "accepting starts one match for both players");
  const m = await prisma.match.findUniqueOrThrow({ where: { id: accepted.matchId }, include: { players: true } });
  check(m.status === "ACTIVE" && m.players.map((p) => p.userId).sort().join() === [a.id, b.id].sort().join(), "the match is between the creator and the friend");
  const late = await refused(call((ack) => sc.emit("challenge:accept", link.code, ack as never)));
  check(late !== "ok", `a used link cannot start a second match (${late})`);
  const busy = await refused(call((ack) => sa.emit("challenge:create", ack as never)));
  check(busy !== "ok", "no new link while in a match");
  const end = once<MatchResultDTO>(sb, "match:end");
  await call((ack) => sa.emit("match:forfeit", accepted.matchId, ack as never));
  const r = await end;
  check(r.winnerId === b.id && r.players.every((p) => p.ratingAfter !== p.ratingBefore), "a challenge match is rated like any other");
  close(sa, sb, sc);
}

async function challengeClosed() {
  console.log("\n— challenge link: cancelled, replaced, expired, closed by another match, dropped on disconnect");
  const tag = Date.now().toString(36).slice(-4);
  const [a, b, c] = await Promise.all([bot(`edge_cx_${tag}`), bot(`edge_cy_${tag}`), bot(`edge_cz_${tag}`)]);
  const [sa, sb, sc] = await Promise.all([connect(URL, a), connect(URL, b), connect(URL, c)]);
  const status = (code: string) => once<ChallengeDTO>(sa, "challenge:status", (s) => s.code === code, 10_000);
  const peek = (code: string) => refused(call((ack) => sc.emit("challenge:peek", code, ack as never)));

  const first = await call<ChallengeDTO>((ack) => sa.emit("challenge:create", ack as never));
  const replacedP = status(first.code);
  const second = await call<ChallengeDTO>((ack) => sa.emit("challenge:create", ack as never));
  check((await replacedP).reason === "cancelled" && (await peek(first.code)) !== "ok", "a new link replaces the old one");
  const cancelledP = status(second.code);
  sa.emit("challenge:cancel");
  check((await cancelledP).reason === "cancelled" && (await peek(second.code)) !== "ok", "cancelling kills the link");

  const third = await call<ChallengeDTO>((ack) => sa.emit("challenge:create", ack as never));
  check((await status(third.code)).reason === "expired" && (await peek(third.code)) !== "ok", `an unused link expires after ${CHALLENGE_SEC} s`);

  const fourth = await call<ChallengeDTO>((ack) => sa.emit("challenge:create", ack as never));
  const startedP = status(fourth.code);
  const found = once<{ matchId: string }>(sa, "match:found");
  await call((ack) => sa.emit("queue:join", ack as never));
  await call((ack) => sb.emit("queue:join", ack as never));
  const { matchId } = await found;
  check((await startedP).reason === "started" && (await peek(fourth.code)) !== "ok", "starting a queue match closes the link");
  const end = once<MatchResultDTO>(sa, "match:end");
  await call((ack) => sa.emit("match:forfeit", matchId, ack as never));
  await end;

  const fifth = await call<ChallengeDTO>((ack) => sa.emit("challenge:create", ack as never));
  sa.close();
  await sleep(500);
  check((await peek(fifth.code)) !== "ok", "the link dies when its creator goes offline");
  close(sb, sc);
}

async function main() {
  await cleanupBots();
  const server = await startServer();
  try {
    await forfeit();
    await disconnect();
    await reconnect();
    await timeout();
    await simultaneous();
    await lateWrongInsideWindow();
    await rematchAccepted();
    await rematchDeclined();
    await rematchLeft();
    await challengeAccepted();
    await challengeClosed();
    console.log("\nAll edge cases passed.");
  } finally {
    server.kill();
    await cleanupBots();
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
