"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const pages = [
  ["/play", "Play"], ["/daily", "Daily"], ["/leaderboard", "Leaderboard"],
  ["/ranks", "Ranks"], ["/admin/integrity", "Integrity"],
];

export function NavLinks({ admin }: { admin: boolean }) {
  const path = usePathname();
  return (
    <nav className="flex h-full items-stretch gap-3 text-xs font-medium text-muted min-[380px]:text-[13px] sm:gap-6 sm:text-sm lg:gap-8">
      {pages.map(([href, label]) => {
        if (label === "Integrity" && !admin) return null;
        const active = path === href || (label === "Play" && path.startsWith("/match/"));
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined} aria-label={label}
            className={`relative items-center hover:text-ink ${label === "Ranks" || label === "Integrity" ? "hidden sm:flex" : "flex"} ${active ? "text-ink" : ""}`}>
            {label === "Leaderboard" ? <><span className="min-[420px]:hidden">Board</span><span className="hidden min-[420px]:inline">{label}</span></> : label}
            {active && <span className="absolute inset-x-0 bottom-0 h-[3px] bg-accent" />}
          </Link>
        );
      })}
    </nav>
  );
}
