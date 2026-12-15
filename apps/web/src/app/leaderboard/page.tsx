import Link from "next/link";
import { prisma } from "@codeza/db";
import { tierOf } from "@codeza/shared";
import { TierBadge } from "@/components/TierBadge";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface Row {
  id: string;
  username: string;
  rating: number;
  rd: number;
  wins: number;
  losses: number;
  draws: number;
}

export default async function LeaderboardPage() {
  const session = await getSession();
  // Ranked by the conservative rating (rating − 2·RD), the same number that sets the tier.
  const rows = await prisma.$queryRaw<Row[]>`
    SELECT id, username, rating, rd, wins, losses, draws FROM "User"
    WHERE (wins + losses + draws) > 0
    ORDER BY (rating - 2 * rd) DESC, rating DESC
    LIMIT 100`;

  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl font-semibold">Leaderboard</h1>
      <p className="mt-1 text-sm text-muted">
        Ranked by conservative rating (rating − 2·RD). Play more to tighten your RD and climb.
      </p>
      {rows.length === 0 ? (
        <p className="mt-8 rounded-xl border border-line bg-surface p-6 text-sm text-muted">
          Nobody has played yet.{" "}
          <Link href="/play" className="text-accent hover:underline">
            Be the first
          </Link>
          .
        </p>
      ) : (
        <div className="mt-8 overflow-hidden rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-surface text-left text-xs text-faint">
              <tr>
                <th className="w-14 px-4 py-2.5 font-normal">#</th>
                <th className="px-4 py-2.5 font-normal">Player</th>
                <th className="px-4 py-2.5 text-right font-normal">Rating</th>
                <th className="px-4 py-2.5 text-right font-normal">W-L-D</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id} className={`border-t border-line ${r.id === session?.userId ? "bg-accent/5" : "hover:bg-surface/60"}`}>
                  <td className="px-4 py-2.5 font-mono text-faint">{i + 1}</td>
                  <td className="px-4 py-2.5">
                    <Link href={`/profile/${r.username}`} className="flex items-center gap-3 hover:text-accent">
                      <TierBadge tier={tierOf(r.rating, r.rd)} size="sm" />
                      <span className="font-medium">{r.username}</span>
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">
                    {Math.round(r.rating)} <span className="text-xs text-faint">±{Math.round(r.rd * 2)}</span>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">
                    <span className="text-good">{r.wins}</span>-<span className="text-bad">{r.losses}</span>-<span className="text-muted">{r.draws}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
