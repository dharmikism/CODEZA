import { redirect } from "next/navigation";
import { conservativeRating, effectiveRd, tierOf, tierProgress, TIER_LETTERS } from "@codeza/shared";
import { getCurrentUser } from "@/lib/auth";
import { TierBadge } from "@/components/TierBadge";
import { PlayClient } from "./PlayClient";

export const dynamic = "force-dynamic";

export default async function PlayPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/play");
  const rd = effectiveRd(user);
  const tier = tierOf(user.rating, rd);
  const next = TIER_LETTERS[TIER_LETTERS.indexOf(tier) + 1];
  const progress = tierProgress(user.rating, rd);
  return (
    <main className="mx-auto grid max-w-5xl gap-6 px-4 py-12 md:grid-cols-[1fr_300px]">
      <PlayClient />
      <aside className="h-fit rounded-2xl border border-line bg-surface p-5">
        <div className="flex items-center gap-4">
          <TierBadge tier={tier} size="lg" />
          <div>
            <p className="text-sm text-muted">Your rank</p>
            <p className="text-2xl font-semibold">Tier {tier}</p>
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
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
          <div className="mt-5">
            <div className="mb-1.5 flex justify-between text-xs text-muted">
              <span>Progress to {next}</span>
              <span className="font-mono">{Math.round(conservativeRating(user.rating, rd))}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-accent" style={{ width: `${Math.max(3, progress * 100)}%` }} />
            </div>
          </div>
        )}
      </aside>
    </main>
  );
}
