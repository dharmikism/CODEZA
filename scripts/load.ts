/**
 * Load test: N concurrent matches (2N bot players) against the running realtime server.
 * Every player queues at once, submits a wrong answer, then the reference; checks that
 * everyone was paired exactly once and every match ended with a winner.
 *
 *   npm run dev:realtime   (another terminal)
 *   npm run load -- 8      (default 5 matches)
 */
import type { MatchResultDTO, MatchStateDTO, SubmissionDTO } from "@codeza/shared";
import { bot, call, check, cleanupBots, connect, once, prisma, sleep } from "./lib";

const URL = process.env.NEXT_PUBLIC_REALTIME_URL ?? "http://localhost:4000";
const N = Number(process.argv[2] ?? 5);

async function main() {
  await cleanupBots();
  const users = await Promise.all(Array.from({ length: N * 2 }, (_, i) => bot(`load_${i}`)));
  const sockets = await Promise.all(users.map((u) => connect(URL, u)));
  const found = sockets.map((s) => once<{ matchId: string }>(s, "match:found", () => true, 30_000));
  const t0 = Date.now();
  await Promise.all(sockets.map((s) => call((ack) => s.emit("queue:join", ack as never))));
  const ids = (await Promise.all(found)).map((f) => f.matchId);
  const byMatch = new Map<string, number[]>();
  ids.forEach((m, i) => byMatch.set(m, [...(byMatch.get(m) ?? []), i]));
  check(byMatch.size === N && [...byMatch.values()].every((v) => v.length === 2), `${N * 2} players paired into ${N} matches in ${Date.now() - t0} ms`);

  const results = await Promise.all(
    [...byMatch.entries()].map(async ([matchId, [i, j]]) => {
      const [si, sj] = [sockets[i], sockets[j]];
      const st = await call<MatchStateDTO>((ack) => si.emit("match:join", matchId, ack as never));
      await call<MatchStateDTO>((ack) => sj.emit("match:join", matchId, ack as never));
      const ref = (await prisma.problem.findUniqueOrThrow({ where: { slug: st.problem.slug } })).referenceSolution!;
      const end = once<MatchResultDTO>(si, "match:end", () => true, 120_000);
      const wrong = once<SubmissionDTO>(sj, "match:submission", () => true, 120_000);
      await call((ack) => sj.emit("match:submit", { matchId, code: "print(0)" }, ack as never));
      await wrong;
      await sleep(Math.random() * 500);
      const started = Date.now();
      await call((ack) => si.emit("match:submit", { matchId, code: ref }, ack as never));
      const r = await end;
      return { ok: r.winnerId === users[i].id, ms: Date.now() - started, slug: st.problem.slug };
    }),
  );
  const slow = Math.max(...results.map((r) => r.ms));
  check(results.every((r) => r.ok), `all ${N} matches won by the correct player`);
  console.log(`  accepted → result: max ${slow} ms (includes the 2 s tie window); problems: ${[...new Set(results.map((r) => r.slug))].join(", ")}`);
  sockets.forEach((s) => s.close());
  await cleanupBots();
  await prisma.$disconnect();
  console.log(`\nLoad test passed (${N} concurrent matches).`);
}

main().catch(async (e) => {
  console.error(e.message ?? e);
  await cleanupBots().catch(() => {});
  process.exit(1);
});
