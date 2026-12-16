import Link from "next/link";
import { GAME, TIER_LETTERS, conservativeRating, effectiveRd, tierIndex, tierRange } from "@codeza/shared";
import { TierBadge } from "@/components/TierBadge";
import { getCurrentUser } from "@/lib/auth";
import { rankedPlayers } from "@/lib/ranking";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ranks · Codeza" };

function rangeLabel(i: number): string {
  const { min, max } = tierRange(i);
  if (min === null) return `below ${max}`;
  if (max === null) return `${min}+`;
  return `${min}–${max - 1}`;
}

export default async function RanksPage() {
  const [user, players] = await Promise.all([getCurrentUser(), rankedPlayers()]);
  const counts = new Array<number>(TIER_LETTERS.length).fill(0);
  for (const p of players) counts[tierIndex(p.rating, p.rd)]++;

  const mine = user ? (() => {
    const rd = effectiveRd(user);
    return { index: tierIndex(user.rating, rd), score: Math.round(conservativeRating(user.rating, rd)), rd: Math.round(rd) };
  })() : null;

  // A at the top, Z at the bottom.
  const ladder = TIER_LETTERS.map((letter, i) => ({ letter, i })).reverse();

  return (
    <main className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="text-3xl font-semibold">Ranks</h1>
      <p className="mt-1 text-sm text-muted">
        26 letters, from Z at the bottom to A at the top. Your letter comes from your <em>conservative rating</em>: rating − 2·RD.
      </p>

      <div className="mt-8 grid gap-8 md:grid-cols-[minmax(0,22rem)_1fr]">
        <section aria-labelledby="ladder" className="overflow-hidden rounded-xl border border-line">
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
                const isMine = mine?.index === i;
                return (
                  <tr key={letter} className={`border-t border-line ${isMine ? "bg-accent/10" : ""}`} aria-current={isMine ? "true" : undefined}>
                    <td className="px-4 py-1.5">
                      <span className="flex items-center gap-2">
                        <TierBadge tier={letter} size="sm" />
                        {isMine && <span className="text-xs font-medium text-accent">You</span>}
                      </span>
                    </td>
                    <td className="px-4 py-1.5 font-mono text-muted">{rangeLabel(i)}</td>
                    <td className="px-4 py-1.5 text-right font-mono text-faint">{counts[i] || "·"}</td>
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
                <span className="font-mono text-ink">{mine.score}</span>: rank <span className="font-semibold text-ink">{TIER_LETTERS[mine.index]}</span>.
              </p>
              <p className="mt-2">
                <Link href={`/profile/${user.username}`} className="underline decoration-faint underline-offset-4 hover:decoration-ink">
                  Your profile
                </Link>{" "}
                shows your progress to the next letter and your rating history.
              </p>
            </section>
          )}

          <section>
            <h2 className="font-semibold text-ink">Why the conservative rating?</h2>
            <p className="mt-2">
              Codeza uses Glicko-2. Every player has a rating and an RD (rating deviation): how unsure the system still is about that rating.
              Everyone starts at {GAME.defaultRating} ± {GAME.defaultRd}, which puts a new player at rank Y.
              Each match lowers your RD, so your letter climbs as you play, even before your rating moves much.
              A letter is a claim the system is fairly sure of, not a lucky streak.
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
              <li>Beating a stronger opponent earns more than beating a weaker one; losing to a weaker one costs more.</li>
              <li>While your RD is high your rating moves fast. As it shrinks, each match moves it less.</li>
              <li>
                Time away makes the system less sure again: your RD grows a little each day you don&apos;t play, so your letter and leaderboard
                spot slowly slip. Your rating itself stays the same, and one match starts tightening it again.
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
