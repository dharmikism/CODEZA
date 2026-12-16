import Link from "next/link";
import { dailyProblemId, prisma, solvedDays } from "@codeza/db";
import { dailyStats, londonDay, nextReset } from "@codeza/shared";
import { getCurrentUser } from "@/lib/auth";
import { DailyRoom } from "./DailyRoom";
import { dailyHints } from "./hints";

export const dynamic = "force-dynamic";
export const metadata = { title: "Daily problem · Codeza" };

export default async function DailyPage() {
  const day = londonDay();
  const [id, user] = await Promise.all([dailyProblemId(day), getCurrentUser()]);
  if (!id) return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">Daily problem unavailable</h1>
      <p className="mt-2 text-muted">Please check back soon.</p>
      <Link href="/play" className="mt-4 inline-block text-accent">Back to play</Link>
    </main>
  );

  // This is the complete browser payload. Hidden cases and solutions stay on the server.
  const [{ testCases, ...problem }, days, count] = await Promise.all([
    prisma.problem.findUniqueOrThrow({
      where: { id },
      select: {
        slug: true, title: true, difficulty: true, statement: true, timeLimitMs: true,
        memoryLimitMb: true, starterCode: true,
        testCases: {
          where: { isSample: true }, orderBy: { ordinal: "asc" },
          select: { input: true, expected: true },
        },
      },
    }),
    user ? solvedDays(user.id) : [],
    prisma.dailySolve.count({ where: { day } }),
  ]);
  const stats = dailyStats(days, day);
  return (
    <DailyRoom
      key={`${day}:${user?.id}`} day={day} reset={nextReset(day)} serverNow={Date.now()}
      problem={{ ...problem, samples: testCases }} userId={user?.id ?? null}
      hint={dailyHints[problem.slug]}
      streak={stats.current} alreadySolved={stats.todaySolved} count={count}
    />
  );
}
