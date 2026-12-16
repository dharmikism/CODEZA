import Link from "next/link";
import { profileStats } from "@/lib/profileStats";
import { CopyProfile } from "./CopyProfile";
import { notFound } from "next/navigation";
import { prisma } from "@codeza/db";
import { effectiveRd, tierColor } from "@codeza/shared";
import { leaderboardPosition } from "@/lib/ranking";
import { usernameFilter } from "@/lib/username";
import { LANDSCAPES, rankProgress } from "@/lib/rankBanner";
import { RankBanner } from "@/components/RankBanner";
import { DailyStats } from "@/components/DailyStats";
import { duration, END_REASON_SHORT, timeAgo } from "@/components/format";
import { RatingChart, type RatingPoint } from "@/components/RatingChart";

export const dynamic = "force-dynamic";

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const user = await prisma.user.findFirst({
    where: { username: usernameFilter(username) },
    select: {
      id: true, username: true, createdAt: true, wins: true, losses: true, draws: true,
      rating: true, rd: true, volatility: true, lastRatedAt: true,
    },
  });
  if (!user) notFound();

  const now = Date.now();
  const rd = effectiveRd(user, now);
  const { tier, next, progress, score } = rankProgress(user.rating, rd);
  const played = user.wins + user.losses + user.draws;

  // Neither a profile nor its chart needs players' saved code.
  const players = { select: { userId: true, user: { select: { username: true } } } } as const;
  const ratings = { ratingBefore: true, ratingAfter: true, result: true } as const;
  const [position, history, rated, stats] = await Promise.all([
    played ? leaderboardPosition({ username: user.username, rating: user.rating, rd }, now) : 0,
    prisma.matchPlayer.findMany({
      where: { userId: user.id, match: { status: { not: "ACTIVE" } } },
      orderBy: { match: { startedAt: "desc" } },
      take: 25,
      select: {
        ...ratings,
        matchId: true, solvedAt: true,
        problem: { select: { title: true } },
        match: { select: { status: true, startedAt: true, endReason: true, players } },
      },
    }),
    prisma.matchPlayer.findMany({
      where: { userId: user.id, match: { status: "FINISHED" }, ratingAfter: { not: null } },
      orderBy: [{ match: { finishedAt: "desc" } }, { matchId: "desc" }],
      take: 100,
      select: { ...ratings, match: { select: { finishedAt: true, players } } },
    }),
    profileStats(user.id, user.rating),
  ]);

  // Rating after each finished match, oldest first (last 100), starting from the signup rating.
  rated.reverse();
  const chart: RatingPoint[] = rated.length
    ? [
        {
          // Starting point: signup, or (when history is cut to 100) just before the oldest shown match.
          at: (played > 100 ? (rated[0].match.finishedAt ?? user.createdAt) : user.createdAt).toISOString(),
          rating: rated[0].ratingBefore,
          label: played > 100 ? "Before these 100 matches" : "Joined",
        },
        ...rated.map((r) => ({
          at: (r.match.finishedAt ?? new Date()).toISOString(),
          rating: r.ratingAfter!,
          label: `${r.result === "WIN" ? "Win" : r.result === "LOSS" ? "Loss" : "Draw"} vs ${r.match.players.find((p) => p.userId !== user.id)?.user.username ?? "?"}`,
        })),
      ]
    : [{ at: user.createdAt.toISOString(), rating: user.rating, label: "Joined" }];

  const color = tierColor(tier);
  const winRate = played ? Math.round((user.wins / played) * 100) + "%" : "—";
  const solveTime = (ms: number | null) => ms === null ? "—" : duration(ms);
  const total = stats.byDifficulty.reduce((sum, level) => sum + level.total, 0);
  const solved = stats.byDifficulty.reduce((sum, level) => sum + level.solved, 0);
  return (
    <main className="mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-8">
      <section aria-label="Player overview" className="overflow-hidden rounded-lg border border-line bg-surface">
        <RankBanner tier={tier}>
          <Link href={`/ranks?tier=${tier}#banners`} title="Preview all profile banners"
            className="group inline-flex w-fit items-center gap-2 text-[13px] font-medium text-zinc-300">
            <span className="font-mono font-bold tracking-wide uppercase" style={{ color }}>Tier {tier}</span>
            <span aria-hidden="true" className="text-faint">/</span>
            <span className="group-hover:underline">{LANDSCAPES[tier][0]}</span> <span aria-hidden="true">↗</span>
          </Link>
          <div className="my-2 flex min-w-0 items-center gap-3 sm:gap-4">
            <h1 className="min-w-0 text-[clamp(1.75rem,4vw,3rem)] leading-tight font-bold [overflow-wrap:anywhere]">{user.username}</h1>
            <CopyProfile />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-zinc-300">
            <Link href={`/leaderboard?q=${user.username}`} className="font-semibold text-ink underline-offset-4 hover:underline">
              {position ? `#${position} worldwide` : "Unranked"}
            </Link>
            <span className="text-faint">/</span>
            <time dateTime={user.createdAt.toISOString()}>
              Joined {user.createdAt.toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" })}
            </time>
          </div>
          <Link href="/ranks" className="mt-5 block w-full max-w-80 text-xs text-zinc-300">
            <div className="flex justify-between gap-2">
              <span>Score <b className="font-mono text-ink">{score}</b></span>
              <span>{next ? `${next.points} ${next.points === 1 ? "point" : "points"} to tier ${next.tier}` : "Highest tier"}</span>
            </div>
            <div className="mt-2 h-1 overflow-hidden bg-white/15">
              <div className="h-full" style={{ width: `${progress * 100}%`, background: color }} />
            </div>
          </Link>
        </RankBanner>
        <dl className="career">
          <Metric label="Rating" value={Math.round(user.rating)}>
            Peak <span data-stat="peak-rating">{Math.round(stats.peakRating)}</span>
          </Metric>
          <Metric label="Problems solved" value={stats.uniqueSolved} stat="unique-solved">Unique problems</Metric>
          <Metric label="Avg. solve time" value={solveTime(stats.averageSolveMs)} stat="avg-solve">
            Best <span data-stat="fastest-solve">{solveTime(stats.fastestSolveMs)}</span>
          </Metric>
          <Metric label="Matches" value={played}>{stats.ratedSolved} solved</Metric>
          <Metric label="Win rate" value={winRate}>
            {played ? <><span className="text-good">{user.wins}W</span> {user.losses}L {user.draws}D</> : "No matches yet"}
          </Metric>
          <Metric label="Win streak" value={stats.winStreak} stat="win-streak">Best {stats.bestWinStreak}</Metric>
        </dl>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(340px,1fr)]">
        <section className="min-w-0 rounded-lg border border-line bg-surface p-4 sm:p-6">
          <RatingChart points={chart} />
        </section>
        <div className="grid overflow-hidden rounded-lg border border-line">
          <DailyStats userId={user.id} now={now} />
        </div>

        <section className="min-w-0 self-start overflow-hidden rounded-lg border border-line bg-surface max-lg:order-last">
          <div className="flex items-center justify-between p-5 sm:px-6">
            <h2 className="font-display text-xl font-bold">Recent matches</h2>
            {history.length > 0 && <span className="font-mono text-xs text-muted">Last {history.length}</span>}
          </div>
          {history.length === 0 ? (
            <p className="border-t border-line p-6 text-sm text-muted">
              No matches yet. <Link href="/play" className="text-ink underline underline-offset-4">Find a match</Link>
            </p>
          ) : (
            <table className="w-full table-fixed text-left text-sm">
              <thead className="border-y border-line bg-bg/40 text-[11px] text-muted">
                <tr>
                  <th className="w-14 py-2 pl-3 font-medium sm:w-24 sm:pl-6">Result</th>
                  <th className="font-medium">Opponent <span className="sm:hidden">/ problem</span></th>
                  <th className="hidden font-medium sm:table-cell">Problem</th>
                  <th className="w-14 text-right font-medium sm:w-20" title="Time to first accepted submission">Solve</th>
                  <th className="w-14 pr-3 text-right font-medium sm:w-20 sm:pr-6">Rating</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => {
                  const opp = h.match.players.find((p) => p.userId !== user.id);
                  const delta = h.ratingAfter === null ? null : Math.round(h.ratingAfter - h.ratingBefore);
                  const result = h.match.status === "ABORTED" ? "Void" : h.result === "WIN" ? "Win" : h.result === "LOSS" ? "Loss" : "Draw";
                  const solveMs = h.solvedAt && h.match.status === "FINISHED" ? h.solvedAt.getTime() - h.match.startedAt.getTime() : null;
                  return (
                    <tr key={h.matchId} className="border-t border-line hover:bg-surface-2">
                      <td className="py-3 pl-3 sm:pl-6">
                        <Link href={`/matches/${h.matchId}`} title="Open match summary" className={`font-semibold underline-offset-4 hover:underline ${result === "Win" ? "text-good" : result === "Loss" ? "text-bad" : "text-muted"}`}>{result}</Link>
                        <time className="mt-0.5 block text-[10px] text-muted" dateTime={h.match.startedAt.toISOString()}>{timeAgo(h.match.startedAt)}</time>
                      </td>
                      <td className="truncate px-1 sm:pr-4">
                        {opp ? <Link href={`/profile/${opp.user.username}`} className="font-medium underline-offset-4 hover:underline">{opp.user.username}</Link> : "—"}
                        <Link href={`/matches/${h.matchId}`} className="block truncate text-xs text-muted sm:hidden">{h.problem.title}</Link>
                      </td>
                      <td className="hidden sm:table-cell">
                        <Link href={`/matches/${h.matchId}`} className="block truncate underline-offset-4 hover:underline">{h.problem.title}</Link>
                        {h.match.endReason && <span className="text-xs text-muted">{END_REASON_SHORT[h.match.endReason]}</span>}
                      </td>
                      <td className="text-right font-mono text-xs text-muted">{solveTime(solveMs)}</td>
                      <td className={`pr-3 text-right font-mono text-xs sm:pr-6 ${delta && delta > 0 ? "text-good" : delta ? "text-bad" : "text-muted"}`}>
                        {delta === null ? "—" : (delta > 0 ? "+" : "") + delta}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        <section className="self-start rounded-lg border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold">Solved by difficulty</h2>
            <span className="font-mono text-sm text-muted">{solved}/{total}</span>
          </div>
          <ul className="my-5 space-y-4">
            {stats.byDifficulty.map((level) => (
              <li key={level.difficulty} className="flex items-center gap-4 text-sm">
                <span className="w-14 text-zinc-300">Level {level.difficulty}</span>
                <div className="flex h-2 flex-1 gap-[3px] bg-surface-2" aria-hidden="true">
                  {Array.from({ length: level.total }, (_, i) => (
                    <div key={i} className={`flex-1 ${i < level.solved ? "bg-accent" : "bg-line"}`} />
                  ))}
                </div>
                <span className="font-mono text-xs">{level.solved}<span className="text-muted">/{level.total}</span></span>
              </li>
            ))}
          </ul>
          <p className="border-t border-line pt-4 text-xs leading-relaxed text-muted">
            Each problem counts once across daily practice and ranked matches. Solve times run from the start of a ranked match to the first accepted submission.
          </p>
        </section>
      </div>
    </main>
  );
}

function Metric({ label, value, stat, children }: { label: string; value: string | number; stat?: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd data-stat={stat} className="my-1.5 font-display text-[1.75rem] leading-none font-bold text-ink tabular-nums">{value}</dd>
      <dd>{children}</dd>
    </div>
  );
}
