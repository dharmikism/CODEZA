import Form from "next/form";
import Link from "next/link";
import { prisma } from "@codeza/db";
import { TIER_LETTERS, tierOf } from "@codeza/shared";
import { TierBadge } from "@/components/TierBadge";
import { getSession } from "@/lib/auth";
import { leaderboardResults, type LeaderboardParams } from "@/lib/leaderboard";
import { rankedPlayers } from "@/lib/ranking";
import { usernameFilter } from "@/lib/username";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leaderboard · Codeza" };

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<LeaderboardParams> }) {
  const [session, players, params] = await Promise.all([getSession(), rankedPlayers(), searchParams]);
  const { query, tier, exact, total, current, pages, rows } = leaderboardResults(players, params);
  const mine = session ? players.findIndex((p) => p.id === session.userId) + 1 : 0;
  const unranked = !tier && !exact && current === 1 && /^[a-zA-Z0-9_]{3,20}$/.test(query)
    ? await prisma.user.findFirst({
        where: { username: usernameFilter(query), wins: 0, losses: 0, draws: 0 },
        select: { username: true },
      })
    : null;
  const pageLink = (page: number) => ({
    pathname: "/leaderboard",
    query: { ...(query && { q: query }), ...(tier && { tier }), page },
  });

  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold">Leaderboard</h1>
        {mine > 0 && session && (
          <Link href={{ pathname: "/leaderboard", query: { q: session.username } }}
            className="rounded-lg border border-accent/30 bg-accent/5 px-3 py-2 text-sm text-accent hover:bg-accent/10">
            My rank <span className="font-mono font-semibold">#{mine}</span>
          </Link>
        )}
      </div>
      <p className="mt-2 text-sm text-muted">
        Your score is your conservative rating (rating − 2·RD).{" "}
        <Link href="/ranks" className="whitespace-nowrap underline decoration-faint underline-offset-4 hover:decoration-ink">
          How ranks work
        </Link>
      </p>
      <Form key={`${tier}:${query}`} action="/leaderboard" role="search" className="mt-7 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_auto_auto]">
        <label className="col-span-2 flex min-w-0 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-muted focus-within:border-accent sm:col-span-1">
          <span className="sr-only">Search players by username</span>
          <svg aria-hidden="true" className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="10.5" cy="10.5" r="7.5" />
            <path d="m16 16 5 5" strokeLinecap="round" />
          </svg>
          <input
            name="q"
            type="search"
            defaultValue={query}
            maxLength={64}
            placeholder="Search players"
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 py-2.5 text-ink outline-none placeholder:text-muted sm:text-sm"
          />
        </label>
        <select
          name="tier"
          aria-label="Filter by tier"
          defaultValue={tier}
          className="min-w-0 rounded-lg border border-line bg-surface px-3 py-2.5 text-sm focus:border-accent"
        >
          <option value="">All tiers</option>
          {TIER_LETTERS.toReversed().map((letter) => <option key={letter} value={letter}>Tier {letter}</option>)}
        </select>
        <button type="submit" className="rounded-lg bg-accent px-4 text-sm font-semibold text-accent-ink hover:bg-accent-hover">
          Search
        </button>
      </Form>
      <div className="my-3 flex items-center justify-between gap-3 text-sm text-muted">
        <p role="status" className="break-all">
          {total} ranked {total === 1 ? "player" : "players"}{tier && ` in tier ${tier}`}{query && <> matching “{query}”</>}
        </p>
        {(query || tier) && <Link href="/leaderboard" className="shrink-0 text-ink hover:underline">Clear search</Link>}
      </div>
      {unranked && (
        <p className="mb-3 rounded-xl border border-line bg-surface p-4 text-sm text-muted">
          <Link href={`/profile/${unranked.username}`} className="break-all font-medium text-ink underline underline-offset-4">
            {unranked.username}
          </Link>{" "}
          hasn&apos;t played a rated match yet.
        </p>
      )}
      {rows.length === 0 ? (
        !unranked && (
          <p className="rounded-xl border border-line bg-surface p-6 text-sm text-muted">
            {tier ? (
              <>No ranked players found in tier {tier}.{" "}
                <Link href={{ pathname: "/leaderboard", query: query ? { q: query } : {} }} className="text-ink underline underline-offset-4">
                  Search all tiers
                </Link>
              </>
            ) : query ? (
              <>No ranked players found. Try part of a username or enter the full username to find an unranked player.</>
            ) : (
              <>Nobody has played yet. <Link href="/play" className="underline underline-offset-4">Be the first</Link>.</>
            )}
          </p>
        )
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <caption className="sr-only">Global leaderboard positions{tier && ` in tier ${tier}`}{query && ` matching ${query}`}</caption>
            <thead className="bg-surface text-left text-xs text-muted">
              <tr>
                <th scope="col" className="w-10 px-2 py-2.5 text-center font-normal sm:w-14 sm:px-4" aria-label="Global rank">#</th>
                <th scope="col" className="px-2 py-2.5 font-normal sm:px-4">Player</th>
                <th scope="col" className="hidden px-4 py-2.5 text-right font-normal sm:table-cell">Score</th>
                <th scope="col" className="px-2 py-2.5 text-right font-normal sm:px-4">Rating</th>
                <th scope="col" className="whitespace-nowrap px-2 py-2.5 text-right font-normal sm:px-4" aria-label="Wins, losses, draws">W-L-D</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ player: r, position }) => (
                <tr key={r.id} className={`border-t border-line ${r.id === session?.userId ? "bg-accent/5" : "hover:bg-surface/60"}`}>
                  <td className="px-2 py-2.5 text-center sm:px-4">
                    {position <= 3 ? (
                      <span
                        className={`inline-grid h-6 w-6 place-items-center rounded-full font-display text-xs font-bold text-bg ${["bg-[#ffc24b]", "bg-[#cbd5e1]", "bg-[#e0915a]"][position - 1]}`}
                        title={["First", "Second", "Third"][position - 1]}
                      >
                        {position}
                      </span>
                    ) : (
                      <span className="font-mono text-muted">{position}</span>
                    )}
                  </td>
                  <td className="px-2 py-2.5 sm:px-4">
                    <Link href={`/profile/${r.username}`} prefetch={false} className="flex items-center gap-2 hover:underline underline-offset-4 sm:gap-3">
                      <TierBadge tier={tierOf(r.rating, r.rd)} size="sm" />
                      <span className="break-all font-medium">{r.username}</span>
                    </Link>
                  </td>
                  <td className="hidden px-4 py-2.5 text-right font-mono font-medium sm:table-cell">{Math.floor(r.score)}</td>
                  <td className="px-2 py-2.5 text-right font-mono sm:px-4">
                    {Math.round(r.rating)} <span className="block text-xs text-muted sm:inline">±{Math.round(r.rd * 2)}</span>
                  </td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono sm:px-4">
                    <span className="text-good">{r.wins}</span>-<span className="text-bad">{r.losses}</span>-<span className="text-muted">{r.draws}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="Leaderboard pages" className="mt-4 grid grid-cols-3 items-center text-center text-sm">
          {current > 1 && <Link className="justify-self-start py-2 hover:underline" href={pageLink(current - 1)}>Previous</Link>}
          <span className="col-start-2 text-muted">Page {current} of {pages}</span>
          {current < pages && <Link className="justify-self-end py-2 hover:underline" href={pageLink(current + 1)}>Next</Link>}
        </nav>
      )}
    </main>
  );
}
