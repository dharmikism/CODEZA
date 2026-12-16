import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@codeza/db";
import { TIER_LETTERS, effectiveRd, tierOf, tierProgress } from "@codeza/shared";
import { rankedPlayers } from "@/lib/ranking";
import { TierBadge } from "@/components/TierBadge";
import { END_REASON_SHORT, timeAgo } from "@/components/format";
import { RatingChart, type RatingPoint } from "@/components/RatingChart";

export const dynamic = "force-dynamic";

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const user = await prisma.user.findFirst({ where: { username: { equals: username, mode: "insensitive" } } });
  if (!user) notFound();

  const history = await prisma.matchPlayer.findMany({
    where: { userId: user.id, match: { status: { not: "ACTIVE" } } },
    orderBy: { match: { startedAt: "desc" } },
    take: 25,
    include: {
      problem: { select: { title: true } },
      match: { include: { players: { include: { user: { select: { username: true, id: true } } } } } },
    },
  });

  // Rating after each finished match, oldest first (last 100), starting from the signup rating.
  const rated = await prisma.matchPlayer.findMany({
    where: { userId: user.id, match: { status: "FINISHED" }, ratingAfter: { not: null } },
    orderBy: { match: { finishedAt: "desc" } },
    take: 100,
    include: { match: { select: { finishedAt: true, players: { select: { userId: true, user: { select: { username: true } } } } } } },
  });
  rated.reverse();
  const chart: RatingPoint[] = rated.length
    ? [
        {
          // Starting point: signup, or (when history is cut to 100) just before the oldest shown match.
          at: (rated.length === 100 ? (rated[0].match.finishedAt ?? user.createdAt) : user.createdAt).toISOString(),
          rating: rated[0].ratingBefore,
          label: rated.length === 100 ? "Before these 100 matches" : "Joined",
        },
        ...rated.map((r) => ({
          at: (r.match.finishedAt ?? new Date()).toISOString(),
          rating: r.ratingAfter!,
          label: `${r.result === "WIN" ? "Win" : r.result === "LOSS" ? "Loss" : "Draw"} vs ${r.match.players.find((p) => p.userId !== user.id)?.user.username ?? "?"}`,
        })),
      ]
    : [];

  const rd = effectiveRd(user);
  const tier = tierOf(user.rating, rd);
  const next = TIER_LETTERS[TIER_LETTERS.indexOf(tier) + 1];
  const played = user.wins + user.losses + user.draws;
  const position = (await rankedPlayers()).findIndex((p) => p.id === user.id) + 1;

  return (
    <main className="mx-auto max-w-5xl px-4 py-12">
      <section className="flex flex-wrap items-center gap-6 rounded-xl border border-line bg-surface p-6">
        <TierBadge tier={tier} size="xl" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-3xl font-semibold">{user.username}</h1>
          <p className="mt-1 text-sm text-muted">
            <Link href="/ranks" className="hover:underline decoration-faint underline-offset-4 hover:decoration-ink">
              Tier {tier}
            </Link>
            {position > 0 && <> · #{position} on the leaderboard</>} · joined {user.createdAt.toLocaleDateString()}
          </p>
          {next && (
            <div className="mt-4 max-w-sm">
              <div className="mb-1 flex justify-between text-xs text-faint">
                <span>{tier}</span>
                <span>{next}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(3, tierProgress(user.rating, rd) * 100)}%` }} />
              </div>
            </div>
          )}
        </div>
        <dl className="grid grid-cols-3 gap-3 text-center">
          <Stat label="Rating" value={`${Math.round(user.rating)}`} sub={`±${Math.round(rd * 2)}`} />
          <Stat label="Played" value={String(played)} sub={played ? `${Math.round((user.wins / played) * 100)}% wins` : "—"} />
          <Stat
            label="W-L-D"
            value={
              <>
                <span className="text-good">{user.wins}</span>-<span className="text-bad">{user.losses}</span>-{user.draws}
              </>
            }
          />
        </dl>
      </section>

      {chart.length >= 2 && (
        <section className="mt-6 rounded-xl border border-line bg-surface p-5">
          <h2 className="mb-3 text-sm font-medium text-muted">Rating history</h2>
          <RatingChart points={chart} />
        </section>
      )}

      <h2 className="mt-10 mb-3 text-sm font-medium text-muted">Recent matches</h2>
      {history.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface p-6 text-sm text-muted">
          No matches yet.{" "}
          <Link href="/play" className="underline decoration-faint underline-offset-4 hover:decoration-ink">
            Play one
          </Link>
          .
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-surface text-left text-xs text-faint">
              <tr>
                <th className="px-4 py-2.5 font-normal">Result</th>
                <th className="px-4 py-2.5 font-normal">Opponent</th>
                <th className="px-4 py-2.5 font-normal">Problem</th>
                <th className="px-4 py-2.5 text-right font-normal">Rating</th>
                <th className="px-4 py-2.5 text-right font-normal">When</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => {
                const opp = h.match.players.find((p) => p.userId !== user.id);
                const delta = h.ratingAfter !== null ? h.ratingAfter - h.ratingBefore : null;
                const aborted = h.match.status === "ABORTED";
                return (
                  <tr key={h.matchId} className="border-t border-line hover:bg-surface/60">
                    <td className="px-4 py-2.5">
                      <Link href={`/matches/${h.matchId}`} className="hover:underline">
                        {aborted ? (
                          <span className="text-faint">Aborted</span>
                        ) : (
                          <span className={h.result === "WIN" ? "text-good" : h.result === "LOSS" ? "text-bad" : "text-muted"}>
                            {h.result === "WIN" ? "Win" : h.result === "LOSS" ? "Loss" : "Draw"}
                          </span>
                        )}
                      </Link>
                      {h.match.endReason && <span className="ml-2 text-xs text-faint">{END_REASON_SHORT[h.match.endReason]}</span>}
                    </td>
                    <td className="px-4 py-2.5">
                      {opp ? (
                        <Link href={`/profile/${opp.user.username}`} className="hover:underline underline-offset-4">
                          {opp.user.username}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-muted">{h.problem.title}</td>
                    <td className="px-4 py-2.5 text-right font-mono">
                      {delta === null ? (
                        <span className="text-faint">—</span>
                      ) : (
                        <span className={delta > 0.5 ? "text-good" : delta < -0.5 ? "text-bad" : "text-faint"}>
                          {delta >= 0 ? "+" : ""}
                          {Math.round(delta)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs text-faint">{timeAgo(h.match.startedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: string }) {
  return (
    <div className="rounded-xl bg-surface-2 px-4 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-mono text-xl">{value}</dd>
      {sub && <dd className="text-[11px] text-faint">{sub}</dd>}
    </div>
  );
}
