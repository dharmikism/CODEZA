const SIZES = {
  sm: "h-6 w-6 text-xs rounded-md",
  md: "h-9 w-9 text-base rounded-lg",
  lg: "h-16 w-16 text-3xl rounded-xl",
  xl: "h-24 w-24 text-5xl rounded-xl",
};

export function TierBadge({ tier, size = "md" }: { tier: string; size?: keyof typeof SIZES }) {
  return (
    <span
      title={`Tier ${tier}`}
      className={`inline-grid shrink-0 place-items-center border border-line bg-surface-2 font-mono font-semibold text-ink ${SIZES[size]}`}
    >
      {tier}
    </span>
  );
}
