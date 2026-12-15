import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma, type AntiCheatEvent } from "@codeza/db";
import { VERDICT_LABEL, tierOf, type Verdict } from "@codeza/shared";
import { TierBadge } from "@/components/TierBadge";
import { getSession } from "@/lib/auth";
import { END_REASON_SHORT, duration } from "@/components/format";

export const dynamic = "force-dynamic";

/** Summarises the anti-cheat log for one player. */
function integrity(events: AntiCheatEvent[], matchEnd: number) {
  let pastes = 0;
  let pastedChars = 0;
  let largeInserts = 0;
  let tabSwitches = 0;
  let hiddenMs = 0;
  let hiddenSince: number | null = null;
  for (const e of [...events].sort((a, b) => a.clientAt.getTime() - b.clientAt.getTime())) {
    const data = (e.data ?? {}) as { chars?: number };
    if (e.type === "PASTE") {
      pastes++;
      pastedChars += Number(data.chars ?? 0);
    } else if (e.type === "LARGE_INSERT") largeInserts++;
    else if (e.type === "TAB_HIDDEN") {
      tabSwitches++;
      hiddenSince = e.clientAt.getTime();
    } else if (e.type === "TAB_VISIBLE" && hiddenSince !== null) {
      hiddenMs += e.clientAt.getTime() - hiddenSince;
      hiddenSince = null;
    }
  }
  if (hiddenSince !== null) hiddenMs += Math.max(0, matchEnd - hiddenSince);
  const flagged = pastedChars > 200 || largeInserts > 0 || hiddenMs > 60_000 || tabSwitches > 5;
  return { pastes, pastedChars, largeInserts, tabSwitches, hiddenMs, flagged };
}

export default async function MatchSummaryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  const match = await prisma.match.findUnique({
    where: { id },
    include: {
      players: { include: { user: { select: { username: true } }, problem: { select: { title: true, slug: true } } } },
      submissions: { orderBy: { submittedAt: "asc" } },
      antiCheatEvents: true,
    },
  });
  if (!match) notFound();

  const isActive = match.status === "ACTIVE";
  const isPlayer = match.players.some((p) => p.userId === session?.userId);
  if (isActive) {
    return (
      <main className="mx-auto max-w-xl px-4 py-24 text-center">
        <p className="text-lg font-medium">This match is still in progress.</p>
        {isPlayer && (
          <Link href={`/match/${id}`} className="mt-6 inline-block rounded-lg bg-accent px-5 py-2.5 font-semibold text-accent-ink">
            Back to the match
          </Link>
        )}
      </main>
    );
  }

  const start = match.startedAt.getTime();
  const end = (match.finishedAt ?? match.endsAt).getTime();
  const problem = match.players[0]?.problem;
  const name = (uid: string) => match.players.find((p) => p.userId === uid)?.user.username ?? "?";

  return (
    <main className="mx-auto max-w-5xl px-4 py-12">
      <p className="text-sm text-muted">
        Match summary · {match.startedAt.toLocaleString()} · lasted {duration(end - start)}
      </p>
      <h1 className="mt-1 text-3xl font-semibold">{problem?.title ?? "Match"}</h1>
      <p className="mt-1 text-sm text-muted">
        {match.status === "ABORTED"
          ? "Aborted: no rating change"
          : match.winnerId
            ? `${name(match.winnerId)} won (${END_REASON_SHORT[match.endReason ?? ""] ?? match.endReason})`
            : `Draw (${END_REASON_SHORT[match.endReason ?? ""] ?? "no winner"})`}
      </p>

      <section className="mt-8 grid gap-4 md:grid-cols-2">
        {match.players.map((p) => {
          const delta = p.ratingAfter !== null ? p.ratingAfter - p.ratingBefore : 0;
          const subs = match.submissions.filter((s) => s.userId === p.userId);
          const ac = integrity(match.antiCheatEvents.filter((e) => e.userId === p.userId), end);
          const last = subs.at(-1);
          const accepted = subs.find((s) => s.verdict === "ACCEPTED");
          const shown = accepted ?? last;
          return (
            <div key={p.userId} className={`rounded-2xl border bg-surface p-5 ${match.winnerId === p.userId ? "border-accent/40" : "border-line"}`}>
              <div className="flex items-center gap-3">
                <TierBadge tier={tierOf(p.ratingAfter ?? p.ratingBefore, p.rdAfter ?? p.rdBefore)} />
                <div className="min-w-0 flex-1">
                  <Link href={`/profile/${p.user.username}`} className="font-medium hover:text-accent">
                    {p.user.username}
                  </Link>
                  <p className="text-xs text-muted">
                    {p.solvedAt ? `solved at ${duration(p.solvedAt.getTime() - start)}` : "did not solve"}
                    {p.largeRuntimeMs !== null && ` · ${p.largeRuntimeMs} ms on large tests`}
                  </p>
                </div>
                <div className="text-right font-mono">
                  <p>{Math.round(p.ratingAfter ?? p.ratingBefore)}</p>
                  <p className={`text-xs ${delta > 0.5 ? "text-good" : delta < -0.5 ? "text-bad" : "text-faint"}`}>
                    {delta >= 0 ? "+" : ""}
                    {Math.round(delta)}
                  </p>
                </div>
              </div>

              <h3 className="mt-5 mb-2 text-xs uppercase tracking-widest text-faint">Submissions</h3>
              {subs.length === 0 ? (
                <p className="text-sm text-faint">None</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {subs.map((s) => (
                    <li key={s.id} className="flex justify-between gap-3">
                      <span className="font-mono text-xs text-faint">{duration(s.submittedAt.getTime() - start)}</span>
                      <span className={`flex-1 ${s.verdict === "ACCEPTED" ? "text-good" : "text-muted"}`}>{VERDICT_LABEL[s.verdict as Verdict]}</span>
                      <span className="font-mono text-xs text-faint">
                        {s.passed}/{s.total}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <h3 className="mt-5 mb-2 flex items-center gap-2 text-xs uppercase tracking-widest text-faint">
                Integrity log
                <span className={`rounded px-1.5 py-0.5 text-[10px] normal-case tracking-normal ${ac.flagged ? "bg-warn/15 text-warn" : "bg-good/10 text-good"}`}>
                  {ac.flagged ? "worth a look" : "nothing unusual"}
                </span>
              </h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted">Pastes</dt>
                <dd className="text-right font-mono">
                  {ac.pastes} <span className="text-xs text-faint">({ac.pastedChars} chars)</span>
                </dd>
                <dt className="text-muted">Large inserts</dt>
                <dd className="text-right font-mono">{ac.largeInserts}</dd>
                <dt className="text-muted">Tab switches</dt>
                <dd className="text-right font-mono">{ac.tabSwitches}</dd>
                <dt className="text-muted">Time away</dt>
                <dd className="text-right font-mono">{duration(ac.hiddenMs)}</dd>
              </dl>

              {shown && (
                <details className="mt-5">
                  <summary className="cursor-pointer text-sm text-muted hover:text-ink">
                    {accepted ? "Accepted code" : "Last submitted code"}
                  </summary>
                  <pre className="mt-2 max-h-96 overflow-auto rounded-lg bg-bg p-3 font-mono text-xs leading-relaxed">{shown.code}</pre>
                </details>
              )}
            </div>
          );
        })}
      </section>

      <div className="mt-8 flex gap-3">
        <Link href="/play" className="rounded-lg bg-accent px-5 py-2.5 font-semibold text-accent-ink hover:brightness-110">
          Play again
        </Link>
        {isPlayer && (
          <Link href={`/match/${id}`} className="rounded-lg border border-line px-5 py-2.5 hover:bg-surface-2">
            Open match room
          </Link>
        )}
      </div>
    </main>
  );
}
