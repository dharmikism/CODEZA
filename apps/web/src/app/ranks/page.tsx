import Link from "next/link";
import { GAME, TIER_LETTERS, effectiveRd } from "@codeza/shared";
import { TierBadge } from "@/components/TierBadge";
import { getCurrentUser } from "@/lib/auth";
import { tierCounts } from "@/lib/ranking";
import { rankProgress, rangeLabel } from "@/lib/rankBanner";
import { BannerPreview } from "./BannerPreview";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ranks · Codeza" };

export default async function RanksPage({ searchParams }: { searchParams: Promise<{ tier?: string | string[] }> }) {
  const now = Date.now();
  const [user, counts, { tier }] = await Promise.all([getCurrentUser(), tierCounts(now), searchParams]);

  const mine = user ? (() => {
    const rd = effectiveRd(user, now);
    return { ...rankProgress(user.rating, rd), rd: Math.round(rd) };
  })() : null;
  const preview = typeof tier === "string" && TIER_LETTERS.includes(tier) ? tier : mine?.tier ?? "A";

  // A at the top, Z at the bottom.
  const ladder = TIER_LETTERS.map((letter, i) => ({ letter, i })).reverse();

  return (
    <main className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-3xl font-semibold">Ranks</h1>
      <p className="mt-1 text-sm text-muted">
        26 letters, from Z at the bottom to A at the top. Your letter comes from your <em>conservative rating</em>: rating − 2·RD.
      </p>

      <div className="mt-8 grid gap-8 md:grid-cols-[minmax(0,22rem)_1fr] md:grid-rows-[auto_1fr]">
        <BannerPreview key={preview} initialTier={preview} />
        <section aria-labelledby="ladder" className="overflow-hidden rounded-xl border border-line md:col-start-1 md:row-start-1 md:row-span-2">
          <h2 id="ladder" className="sr-only">The ladder</h2>
          <table className="w-full text-sm">
            <thead className="bg-surface text-left text-xs text-faint">
              <tr>
                <th className="px-4 py-2 font-normal">Rank</th>
                <th className="px-4 py-2 font-normal">Conservative rating</th>
                <th className="px-4 py-2 text-right font-normal">Players</th>
              </tr>
            </thead>
            <tbody>
              {ladder.map(({ letter, i }) => {
                const isMine = mine?.tier === letter;
                return (
                  <tr key={letter} className={`border-t border-line ${isMine ? "bg-accent/10" : ""}`} aria-current={isMine ? "true" : undefined}>
                    <td className="px-4 py-1.5">
                      <span className="flex items-center gap-2">
                        <TierBadge tier={letter} size="sm" />
                        {isMine && <span className="text-xs font-medium text-accent">You</span>}
                      </span>
                    </td>
                    <td className="px-4 py-1.5 font-mono text-muted">{rangeLabel(i)}</td>
                    <td className="px-4 py-1.5 text-right font-mono text-faint">
                      {counts[i] ? (
                        <Link
                          href={`/leaderboard?tier=${letter}`}
                          prefetch={false}
                          aria-label={`View ${counts[i]} ${counts[i] === 1 ? "player" : "players"} in tier ${letter}`}
                          className="px-1 py-1 text-ink underline decoration-faint underline-offset-4 hover:decoration-ink"
                        >
                          {counts[i]}
                        </Link>
                      ) : "·"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <div className="space-y-6 text-sm leading-relaxed text-muted">
          {mine && user && (
            <section className="rounded-xl border border-line bg-surface p-5">
              <h2 className="font-semibold text-ink">Where you stand</h2>
              <p className="mt-2">
                Rating <span className="font-mono text-ink">{Math.round(user.rating)}</span>, RD{" "}
                <span className="font-mono text-ink">{mine.rd}</span>, so your conservative rating is{" "}
                <span className="font-mono text-ink">{mine.score}</span>, rank <span className="font-semibold text-ink">{mine.tier}</span>.
              </p>
              <p className="mt-2">
                <Link href={`/profile/${user.username}`} className="underline decoration-faint underline-offset-4 hover:decoration-ink">
                  Your profile
                </Link>{" "}
                shows your rating history and a banner that changes with your rank.
              </p>
            </section>
          )}

          <section>
            <h2 className="font-semibold text-ink">Why the conservative rating?</h2>
            <p className="mt-2">
              Codeza uses Glicko-2. Rating deviation (RD) measures uncertainty about a player&apos;s rating.
              Everyone starts with a rating of {GAME.defaultRating} and an RD of {GAME.defaultRd}, which puts a new player at rank Y.
              As you play more matches, your RD usually falls. Your rank can climb even if your rating barely moves.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-ink">How a match is decided</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Both players get the same problem and 15 minutes.</li>
              <li>The first submission that passes every hidden test wins.</li>
              <li>
                If both pass within {GAME.tieWindowMs / 1000} seconds of each other, the faster solution on the large tests wins.
              </li>
              <li>If nobody solves it in time, the match is a draw.</li>
              <li>Forfeiting, or staying disconnected for more than 30 seconds, counts as a loss.</li>
            </ul>
          </section>

          <section>
            <h2 className="font-semibold text-ink">How ratings move</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Beating a stronger opponent earns more than beating a weaker one. Losing to a weaker one costs more.</li>
              <li>While your RD is high your rating moves fast. As it shrinks, each match moves it less.</li>
              <li>
                Your RD grows a little each day you don&apos;t play. Your rating stays the same, but your letter and leaderboard
                spot can slip.
              </li>
              <li>
                Matchmaking looks for an opponent within ±{GAME.queueInitialWindow} rating and widens the search by {GAME.queueWindowGrowth} every{" "}
                {GAME.queueWindowGrowthEveryMs / 1000} seconds.
              </li>
            </ul>
          </section>

          <p className="text-xs text-faint">
            Player counts include everyone who has finished at least one match.{" "}
            <Link href="/leaderboard" className="underline decoration-faint underline-offset-4 hover:decoration-ink">
              See the leaderboard
            </Link>
            .
          </p>
        </div>
      </div>
    </main>
  );
}
