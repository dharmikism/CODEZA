import { tierColor } from "@codeza/shared";

const SIZES = {
  sm: "h-6 w-6 text-xs rounded-md",
  md: "h-9 w-9 text-base rounded-lg",
  lg: "h-16 w-16 text-3xl rounded-xl",
  xl: "h-24 w-24 text-5xl rounded-2xl",
  /** Fills its grid cell (a square). */
  fill: "aspect-square w-full text-sm rounded-md",
};

/** A rank letter, tinted by its tier group (grey at the bottom, gold at A). */
export function TierBadge({ tier, size = "md" }: { tier: string; size?: keyof typeof SIZES }) {
  const c = tierColor(tier);
  return (
    <span
      title={`Tier ${tier}`}
      style={{
        color: c,
        borderColor: `color-mix(in srgb, ${c} 40%, transparent)`,
        background: `linear-gradient(160deg, color-mix(in srgb, ${c} 22%, transparent), color-mix(in srgb, ${c} 6%, transparent))`,
      }}
      className={`inline-grid shrink-0 place-items-center border font-display font-bold ${SIZES[size]}`}
    >
      {tier}
    </span>
  );
}
