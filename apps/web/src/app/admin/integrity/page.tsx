import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@codeza/db";
import { getCurrentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { INTEGRITY_THRESHOLDS, integrity, suspicion } from "@/lib/integrity";
import { duration, timeAgo } from "@/components/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Integrity review · Codeza" };

const SCAN = 300;

export default async function IntegrityReviewPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const user = await getCurrentUser();
  // Hidden from everyone else: a 404, not a 403, so the page's existence is not advertised.
  if (!user || !isAdmin(user.username)) notFound();
  const showAll = (await searchParams).all === "1";

  const matches = await prisma.match.findMany({
    where: { status: { not: "ACTIVE" }, antiCheatEvents: { some: {} } },
    orderBy: { startedAt: "desc" },
    take: SCAN,
    include: {
      players: { select: { userId: true, result: true, solvedAt: true, user: { select: { username: true } } } },
      antiCheatEvents: { select: { userId: true, type: true, data: true, clientAt: true } },
    },
  });

  const rows = matches
    .flatMap((m) => {
      const end = (m.finishedAt ?? m.endsAt).getTime();
      return m.players.map((p) => {
        const s = integrity(
          m.antiCheatEvents.filter((e) => e.userId === p.userId),
          end,
        );
        return { m, p, s, score: suspicion(s), solveMs: p.solvedAt ? p.solvedAt.getTime() - m.startedAt.getTime() : null };
      });
    })
    .filter((r) => showAll || r.s.flagged)
    .sort((a, b) => b.score - a.score || b.m.startedAt.getTime() - a.m.startedAt.getTime());

  const t = INTEGRITY_THRESHOLDS;
  return (
    <main className="mx-auto max-w-6xl px-4 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Integrity review</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Players whose anti-cheat log is worth a look, most suspicious first, from the last {SCAN} finished matches with any events. A
            player is flagged for more than {t.pastedChars} pasted characters, any large insert that wasn&apos;t a paste, more than{" "}
            {t.tabSwitches} tab switches, or more than {t.hiddenMs / 60_000} minute away from the tab. Nothing here is enforced: open the match to
            read the log and the code.
          </p>
        </div>
        <Link href={showAll ? "/admin/integrity" : "/admin/integrity?all=1"} className="rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-surface-2">
          {showAll ? "Flagged only" : "Show everyone with events"}
        </Link>
      </div>

      {rows.length === 0 ? (
        <p className="mt-8 rounded-xl border border-line bg-surface p-6 text-sm text-muted">Nothing flagged.</p>
      ) : (
        <div className="mt-8 overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[46rem] text-sm">
            <thead className="bg-surface text-left text-xs text-faint">
              <tr>
                <th className="px-4 py-2.5 font-normal">Player</th>
                <th className="px-4 py-2.5 font-normal">Match</th>
                <th className="px-4 py-2.5 font-normal">Result</th>
                <th className="px-4 py-2.5 text-right font-normal">Pasted</th>
                <th className="px-4 py-2.5 text-right font-normal">Large inserts</th>
                <th className="px-4 py-2.5 text-right font-normal">Tab switches</th>
                <th className="px-4 py-2.5 text-right font-normal">Away</th>
                <th className="px-4 py-2.5 text-right font-normal">Solved in</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ m, p, s, solveMs }) => (
                <tr key={`${m.id}:${p.userId}`} className="border-t border-line hover:bg-surface/60">
                  <td className="px-4 py-2.5">
                    <Link href={`/profile/${p.user.username}`} className="font-medium hover:underline underline-offset-4">
                      {p.user.username}
                    </Link>
                    {s.flagged && <span className="ml-2 rounded bg-warn/15 px-1.5 py-0.5 text-[10px] text-warn">flagged</span>}
                  </td>
                  <td className="px-4 py-2.5">
                    <Link href={`/matches/${m.id}`} className="underline decoration-faint underline-offset-4 hover:decoration-ink">
                      {timeAgo(m.startedAt)}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5 text-muted">{p.result ? p.result.toLowerCase() : m.status.toLowerCase()}</td>
                  <Num warn={s.pastedChars > t.pastedChars}>
                    {s.pastedChars} <span className="text-faint">chars / {s.pastes}</span>
                  </Num>
                  <Num warn={s.largeInserts > t.largeInserts}>{s.largeInserts}</Num>
                  <Num warn={s.tabSwitches > t.tabSwitches}>{s.tabSwitches}</Num>
                  <Num warn={s.hiddenMs > t.hiddenMs}>{s.hiddenMs ? duration(s.hiddenMs) : "0"}</Num>
                  <Num warn={false}>{solveMs !== null ? duration(solveMs) : "·"}</Num>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}

function Num({ warn, children }: { warn: boolean; children: React.ReactNode }) {
  return <td className={`px-4 py-2.5 text-right font-mono ${warn ? "text-warn" : ""}`}>{children}</td>;
}
