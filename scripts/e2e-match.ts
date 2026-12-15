/**
 * Headless end-to-end match: two bot players queue, get matched, one submits a wrong
 * answer, then the other submits the reference solution and wins. Checks the result,
 * persisted ratings and anti-cheat logging.
 *
 * Needs Postgres, the runner image and a running realtime server:
 *   npm run dev:realtime     (in another terminal)
 *   npm run e2e
 */
import { config } from "dotenv";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
config({ path: join(dirname(fileURLToPath(import.meta.url)), "../.env"), quiet: true } as never);

import { SignJWT } from "jose";
import { io, type Socket } from "socket.io-client";
import { prisma } from "@codeza/db";
import type { ClientToServerEvents, MatchResultDTO, MatchStateDTO, ServerToClientEvents, SubmissionDTO } from "@codeza/shared";

type S = Socket<ServerToClientEvents, ClientToServerEvents>;
const URL = process.env.NEXT_PUBLIC_REALTIME_URL ?? "http://localhost:4000";
const key = new TextEncoder().encode(process.env.JWT_SECRET!);

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    console.error(`✗ ${msg}`);
    process.exit(1);
  }
  console.log(`✓ ${msg}`);
}

async function user(name: string) {
  return prisma.user.upsert({
    where: { username: name },
    create: { username: name, email: `${name}@bots.codeza.local`, passwordHash: "!" },
    update: { rating: 1500, rd: 350, volatility: 0.06 },
  });
}

async function connect(u: { id: string; username: string }): Promise<S> {
  const token = await new SignJWT({ username: u.username })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(u.id)
    .setIssuer("codeza-web")
    .setAudience("codeza-realtime")
    .setExpirationTime("5m")
    .sign(key);
  const s: S = io(URL, { auth: { token }, transports: ["websocket"] });
  await new Promise<void>((res, rej) => {
    s.on("connect", () => res());
    s.on("connect_error", (e) => rej(e));
  });
  return s;
}

const call = <T>(fn: (ack: (r: { ok: boolean; data?: T; error?: string }) => void) => void) =>
  new Promise<T>((res, rej) => fn((r) => (r.ok ? res(r.data as T) : rej(new Error(r.error)))));

const once = <T>(s: S, ev: keyof ServerToClientEvents, pred: (x: T) => boolean = () => true, ms = 60_000) =>
  new Promise<T>((res, rej) => {
    const t = setTimeout(() => rej(new Error(`timeout waiting for ${ev}`)), ms);
    const h = (x: T) => {
      if (!pred(x)) return;
      clearTimeout(t);
      s.off(ev, h as never);
      res(x);
    };
    s.on(ev, h as never);
  });

/** Removes the bot accounts and their matches so they never show up on the leaderboard. */
async function cleanup() {
  const bots = await prisma.user.findMany({ where: { email: { endsWith: "@bots.codeza.local" } }, select: { id: true } });
  const ids = bots.map((b) => b.id);
  if (!ids.length) return;
  await prisma.match.deleteMany({ where: { players: { some: { userId: { in: ids } } } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

async function main() {
  await cleanup();
  const [alice, bob] = await Promise.all([user("e2e_alice"), user("e2e_bob")]);
  const [sa, sb] = await Promise.all([connect(alice), connect(bob)]);
  assert(sa.connected && sb.connected, "both bots connected");

  const foundA = once<{ matchId: string }>(sa, "match:found");
  const foundB = once<{ matchId: string }>(sb, "match:found");
  await call((ack) => sa.emit("queue:join", ack as never));
  await call((ack) => sb.emit("queue:join", ack as never));
  const [{ matchId }, { matchId: matchIdB }] = await Promise.all([foundA, foundB]);
  assert(matchId === matchIdB, `matched into ${matchId}`);

  const stateA = await call<MatchStateDTO>((ack) => sa.emit("match:join", matchId, ack as never));
  const stateB = await call<MatchStateDTO>((ack) => sb.emit("match:join", matchId, ack as never));
  assert(stateA.problem.slug === stateB.problem.slug, `same problem: ${stateA.problem.slug}`);
  assert(stateA.endsAt > Date.now(), "timer running");
  assert(stateA.problem.samples.length > 0 && !("tests" in stateA.problem), "only samples are sent to the client");

  const problem = await prisma.problem.findUniqueOrThrow({ where: { slug: stateA.problem.slug } });

  // Sample run
  const run = await call<{ compileError: string | null; tests: { verdict: string }[] }>((ack) =>
    sa.emit("match:run", { matchId, code: problem.referenceSolution! }, ack as never),
  );
  assert(run.tests.every((t) => t.verdict === "ACCEPTED"), "sample run of reference passes");

  // Bob submits garbage → wrong answer, and Alice sees Bob's status
  const oppSeen = once<{ lastVerdict: string | null }>(sa, "match:opponent", (s) => s.lastVerdict === "WRONG_ANSWER");
  const bobVerdict = once<SubmissionDTO>(sb, "match:submission");
  await call((ack) => sb.emit("match:submit", { matchId, code: "print(0)" }, ack as never));
  const bv = await bobVerdict;
  assert(bv.verdict === "WRONG_ANSWER" && bv.message === undefined, `bob: WRONG_ANSWER on test ${bv.failedTest} (no hidden data leaked)`);
  await oppSeen;
  assert(true, "alice sees bob's wrong answer in opponent status");

  // Anti-cheat events from Alice
  sa.emit("anticheat:events", { matchId, events: [{ type: "PASTE", at: Date.now(), data: { chars: 120 } }, { type: "TAB_HIDDEN", at: Date.now() }] });

  // Alice submits the reference → wins after the tie window
  const endA = once<MatchResultDTO>(sa, "match:end");
  const endB = once<MatchResultDTO>(sb, "match:end");
  const aliceVerdict = once<SubmissionDTO>(sa, "match:submission");
  await call((ack) => sa.emit("match:submit", { matchId, code: problem.referenceSolution! }, ack as never));
  const av = await aliceVerdict;
  assert(av.verdict === "ACCEPTED" && av.passed === av.total, `alice: ACCEPTED ${av.passed}/${av.total}`);
  const [ra, rb] = await Promise.all([endA, endB]);
  assert(ra.winnerId === alice.id && rb.winnerId === alice.id, `match ended: ${ra.endReason}, alice wins`);
  const pa = ra.players.find((p) => p.userId === alice.id)!;
  const pb = ra.players.find((p) => p.userId === bob.id)!;
  assert(pa.ratingAfter > pa.ratingBefore && pb.ratingAfter < pb.ratingBefore,
    `ratings: alice ${pa.ratingBefore.toFixed(0)}→${pa.ratingAfter.toFixed(0)} (${pa.tierBefore}→${pa.tierAfter}), bob ${pb.ratingBefore.toFixed(0)}→${pb.ratingAfter.toFixed(0)} (${pb.tierBefore}→${pb.tierAfter})`);

  const [dbAlice, dbMatch, events] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: alice.id } }),
    prisma.match.findUniqueOrThrow({ where: { id: matchId } }),
    prisma.antiCheatEvent.count({ where: { matchId, userId: alice.id } }),
  ]);
  assert(Math.abs(dbAlice.rating - pa.ratingAfter) < 1e-6, "rating persisted");
  assert(dbMatch.status === "FINISHED" && dbMatch.winnerId === alice.id, "match persisted as FINISHED");
  assert(events === 2, "anti-cheat events persisted");

  // Finished match can still be loaded
  const archived = await call<MatchStateDTO>((ack) => sb.emit("match:join", matchId, ack as never));
  assert(archived.result?.winnerId === alice.id, "finished match state loads with result");

  sa.close();
  sb.close();
  await cleanup();
  await prisma.$disconnect();
  console.log("\nEnd-to-end match passed.");
}

main().catch(async (e) => {
  console.error(e);
  await cleanup().catch(() => {});
  await prisma.$disconnect();
  process.exit(1);
});
