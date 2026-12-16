"use client";

import { useState } from "react";
import Link from "next/link";
import { TIER_LETTERS } from "@codeza/shared";
import { RankBanner } from "@/components/RankBanner";
import { LANDSCAPES, rangeLabel } from "@/lib/rankBanner";

const buttonClass = "size-10 rounded-lg border border-line bg-surface-2 text-lg hover:border-muted disabled:opacity-40";

export function BannerPreview({ initialTier }: { initialTier: string }) {
  const [tier, setTier] = useState(initialTier);
  const index = TIER_LETTERS.indexOf(tier);

  function preview(letter: string) {
    setTier(letter);
    // Share the selected landscape without adding one history entry per click.
    window.history.replaceState(null, "", `/ranks?tier=${letter}#banners`);
  }

  return (
    <section id="banners" aria-labelledby="banner-title" className="scroll-mt-20 overflow-hidden rounded-xl border border-line">
      <RankBanner tier={tier}>
        <h2 id="banner-title" className="text-sm font-medium text-muted">Profile banners</h2>
        <div className="my-2 flex gap-2">
          <button
            type="button"
            className={buttonClass}
            aria-label="Lower tier"
            disabled={index === 0}
            onClick={() => preview(TIER_LETTERS[index - 1])}
          >
            ←
          </button>
          <select
            aria-label="Preview tier"
            className="min-w-0 rounded-lg border border-line bg-surface-2 px-3 font-medium hover:border-muted"
            value={tier}
            onChange={(e) => preview(e.target.value)}
          >
            {TIER_LETTERS.map((letter) => <option key={letter} value={letter}>Tier {letter}</option>)}
          </select>
          <button
            type="button"
            className={buttonClass}
            aria-label="Higher tier"
            disabled={index === TIER_LETTERS.length - 1}
            onClick={() => preview(TIER_LETTERS[index + 1])}
          >
            →
          </button>
        </div>
        <p aria-live="polite" aria-atomic="true">
          <span className="block font-display text-2xl font-bold">{LANDSCAPES[tier][0]}</span>
          <span className="text-xs text-zinc-300">
            Tier {tier} · Conservative rating {rangeLabel(index)}
          </span>
        </p>
        <Link
          href={`/leaderboard?tier=${tier}`}
          prefetch={false}
          className="mt-2 w-fit text-sm font-medium text-ink underline decoration-faint underline-offset-4 hover:decoration-ink"
        >
          View tier {tier} players
        </Link>
      </RankBanner>
    </section>
  );
}
