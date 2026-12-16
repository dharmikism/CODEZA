import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@codeza/db";
import { effectiveRd, tierColor } from "@codeza/shared";
import { getCurrentUser } from "@/lib/auth";
import { RankBanner } from "@/components/RankBanner";
import { LANDSCAPES, rankProgress } from "@/lib/rankBanner";
import { timeAgo } from "@/components/format";
import { PlayClient } from "./PlayClient";
import { DailyCard } from "@/components/DailyCard";

export const dynamic = "force-dynamic";

export default async function PlayPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/play");
  const rd = effectiveRd(user);
  const { tier, next, progress, score } = rankProgress(user.rating, rd);
  const recent = await prisma.matchPlayer.findMany({
    where: { userId: user.id, match: { status: { not: "ACTIVE" } } },
    orderBy: { match: { startedAt: "desc" } },
    take: 5,
    include: {
      problem: { select: { title: true } },
      match: { select: { id: true, startedAt: true, players: { select: { userId: true, user: { select: { username: true } } } } } },
    },
  });
  return (
    <main className="mx-auto grid max-w-5xl gap-6 px-4 py-12 md:grid-cols-[1fr_300px]">
      <div className="min-w-0 space-y-6">
        <PlayClient />
        <DailyCard userId={user.id} />
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-display text-lg font-semibold">Recent matches</h2>
            {recent.length > 0 && (
              <Link href={`/profile/${user.username}`} className="text-sm text-muted hover:text-ink">
                All matches
              </Link>
            )}
          </div>
          {recent.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line px-5 py-8 text-center text-sm text-muted">
              No matches yet. Your first one is a click away.
            </p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
              {recent.map((r) => {
                const opp = r.match.players.find((p) => p.userId !== user.id)?.user.username ?? "?";
                const delta = r.ratingAfter === null ? null : Math.round(r.ratingAfter - r.ratingBefore);
                const res = r.result === "WIN" ? ["W", "bg-good/15 text-good"] : r.result === "LOSS" ? ["L", "bg-bad/15 text-bad"] : r.result === "DRAW" ? ["D", "bg-surface-2 text-muted"] : ["–", "bg-surface-2 text-faint"];
                return (
                  <li key={r.matchId}>
                    <Link href={`/matches/${r.match.id}`} className="flex items-center gap-4 px-5 py-3 transition hover:bg-surface-2">
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg font-display text-sm font-bold ${res[1]}`}>{res[0]}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">vs {opp}</p>
                        <p className="truncate text-xs text-faint">{r.problem.title} · {timeAgo(r.match.startedAt)}</p>
                      </div>
                      {delta !== null && (
                        <span className={`font-mono text-sm ${delta > 0 ? "text-good" : delta < 0 ? "text-bad" : "text-faint"}`}>
                          {delta > 0 ? "+" : delta < 0 ? "−" : "±"}{Math.abs(delta)}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
      <aside className="h-fit overflow-hidden rounded-2xl border border-line bg-surface">
        <Link href={`/profile/${user.username}`} className="group block">
          <RankBanner tier={tier}>
            <p className="text-sm font-medium" style={{ color: tierColor(tier) }}>Tier {tier} · {LANDSCAPES[tier][0]}</p>
            <h2 className="mt-1 truncate font-display text-2xl font-bold group-hover:underline">{user.username}</h2>
          </RankBanner>
        </Link>
        <dl className="mx-5 grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg bg-surface-2 p-3">
            <dt className="text-muted">Rating</dt>
            <dd className="font-mono text-lg">
              {Math.round(user.rating)}
              <span className="text-xs text-faint"> ±{Math.round(rd * 2)}</span>
            </dd>
          </div>
          <div className="rounded-lg bg-surface-2 p-3">
            <dt className="text-muted">Record</dt>
            <dd className="font-mono text-lg">
              <span className="text-good">{user.wins}</span>-<span className="text-bad">{user.losses}</span>-<span className="text-muted">{user.draws}</span>
            </dd>
          </div>
        </dl>
        {next && (
          <div className="mx-5 mt-5">
            <div className="mb-1.5 flex justify-between text-xs text-muted">
              <span>{next.points} points to tier {next.tier}</span>
              <span className="font-mono">{score}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full" style={{ backgroundColor: tierColor(tier), width: `${progress * 100}%` }} />
            </div>
          </div>
        )}
        <Link className="mx-5 my-5 block text-sm text-muted hover:text-ink" href={`/ranks?tier=${next?.tier ?? tier}#banners`}>
          {next ? "Preview next banner" : "Explore rank banners"} →
        </Link>
      </aside>
    </main>
  );
}
