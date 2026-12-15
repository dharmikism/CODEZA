import { tierColor } from "@codeza/shared";

const SIZES = {
  sm: "h-6 w-6 text-xs rounded-md",
  md: "h-9 w-9 text-base rounded-lg",
  lg: "h-16 w-16 text-3xl rounded-xl",
  xl: "h-24 w-24 text-5xl rounded-2xl",
};

export function TierBadge({ tier, size = "md" }: { tier: string; size?: keyof typeof SIZES }) {
  const c = tierColor(tier);
  return (
    <span
      title={`Tier ${tier}`}
      className={`inline-grid shrink-0 place-items-center font-mono font-bold ${SIZES[size]}`}
      style={{ color: c, background: `color-mix(in srgb, ${c} 14%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${c} 45%, transparent)` }}
    >
      {tier}
    </span>
  );
}
