import { useId, type ReactNode } from "react";
import { TIER_LETTERS, tierColor } from "@codeza/shared";
import { LANDSCAPES } from "@/lib/rankBanner";

/** The profile and the ladder preview share the same responsive artwork. */
export function RankBanner({ tier, children }: { tier: string; children: ReactNode }) {
  const id = useId();
  const [, skyline] = LANDSCAPES[tier];
  const color = tierColor(tier);
  const ridge = `${skyline} V250 H0 Z`;
  const orbit = TIER_LETTERS.indexOf(tier) * 360 / TIER_LETTERS.length;

  return (
    <div className="@container relative isolate overflow-hidden bg-surface" data-banner={tier}>
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 -z-20 h-44 w-auto max-w-none select-none @lg:h-56"
        viewBox="-400 0 1000 224"
      >
        <defs>
          <radialGradient id={`${id}-sky`} gradientUnits="userSpaceOnUse" cx="450" cy="166" r="320">
            <stop stopColor={color} />
            <stop offset=".4" stopColor={color} stopOpacity=".42" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${id}-sun`} x2="0" y2="1">
            <stop stopColor="white" />
            <stop offset="1" stopColor={color} />
          </linearGradient>
          <pattern id={`${id}-stars`} width="174" height="94" patternUnits="userSpaceOnUse" fill="white">
            <circle cx="23" cy="41" r=".7" />
            <circle cx="69" cy="18" r="1" />
            <circle cx="117" cy="64" r=".6" />
            <circle cx="152" cy="36" r=".8" />
            <circle cx="55" cy="84" r=".5" />
          </pattern>
        </defs>
        <rect width="600" height="224" fill={`url(#${id}-sky)`} />
        <rect width="600" height="170" fill={`url(#${id}-stars)`} opacity=".65" />
        <g transform="translate(450 99)">
          <g fill="none" stroke="white">
            <circle r="75" opacity=".35" />
            <circle r="92" opacity=".5" strokeDasharray="1 6" />
            <circle r="126" opacity=".18" />
          </g>
          <circle cy="-75" r="3" fill="white" transform={`rotate(${orbit})`} />
          <circle r="59" fill={`url(#${id}-sun)`} />
          <text textAnchor="middle" y="26" fill="#111114" fontSize="76" className="font-display font-bold">{tier}</text>
        </g>
        <path d={ridge} transform="translate(100 12) scale(.8 .8)" fill="#111114" opacity=".3" />
        <path d={ridge} fill="#111114" fillOpacity=".67" />
        <path d={skyline} fill="none" stroke={color} strokeOpacity=".55" />
        <path d={ridge} transform="translate(-100 44) scale(1.2 .94)" fill="#111114" opacity=".8" />
        <path d="M0 143 Q120 116 290 176 T600 144 V224 H0 Z" fill="#111114" />
      </svg>
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-surface via-surface/80 via-35% to-transparent to-56% @lg:bg-linear-to-r @lg:via-35% @lg:to-65%" />
      <div className="flex min-h-56 flex-col justify-center px-5 pt-32 pb-6 @lg:max-w-[61%] @lg:px-8 @lg:py-8">
        {children}
      </div>
    </div>
  );
}
