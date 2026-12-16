import Link from "next/link";
import { dailyProblemId, prisma, solvedDays } from "@codeza/db";
import { dailyStats, londonDay } from "@codeza/shared";

export async function DailyCard({ userId }: { userId?: string }) {
  const day = londonDay();
  const [id, days] = await Promise.all([dailyProblemId(day), userId ? solvedDays(userId) : []]);
  if (!id) return null;
  const problem = await prisma.problem.findUniqueOrThrow({ where: { id }, select: { title: true, difficulty: true } });
  const { todaySolved, current } = dailyStats(days, day);
  const date = new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <Link href="/daily" className="@container group relative isolate block overflow-hidden rounded-2xl border border-white/10 bg-[#14121e] transition-colors hover:border-accent/60">
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[url(/london.svg)] bg-[length:auto_124px] bg-right-bottom bg-no-repeat @xl:bg-[length:auto_84%] @4xl:bg-[length:auto_100%]" />
      <div className="px-6 pt-6 pb-32 @xl:max-w-[60%] @xl:bg-linear-to-r @xl:from-[#14121e] @xl:via-[#14121e]/95 @xl:to-transparent @xl:py-6 @4xl:px-9 @4xl:py-8">
        <div className="flex items-center gap-2 text-sm">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 text-accent" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18M7 14h4m-4 3h7" />
          </svg>
          <span className="font-semibold text-accent-hover">Daily problem</span>
          <span className="text-muted">/</span>
          <time dateTime={day} className="text-zinc-300">{date}</time>
        </div>
        <h2 className="mt-3 font-display text-2xl font-bold @4xl:text-3xl">{problem.title}</h2>
        <p className="mt-1 text-sm text-zinc-300">
          Difficulty {problem.difficulty}/5 · {current ? current + "-day streak" : "Resets at midnight UK time"}
        </p>
        <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold">
          {todaySolved ? <span className="text-good">Solved ✓</span> : "Try today’s problem"}
          <span aria-hidden="true" className="text-lg leading-none text-accent motion-safe:transition-transform motion-safe:group-hover:translate-x-1">→</span>
        </span>
      </div>
    </Link>
  );
}
