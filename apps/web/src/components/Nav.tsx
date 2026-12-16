import Link from "next/link";
import { effectiveRd, tierOf } from "@codeza/shared";
import { getCurrentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { TierBadge } from "./TierBadge";
import { LogoutButton } from "./LogoutButton";

export async function Nav() {
  const user = await getCurrentUser();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-3 sm:gap-6 sm:px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-accent font-mono text-sm font-bold text-accent-ink">Z</span>
          <span className="hidden sm:inline">codeza</span>
        </Link>
        <nav className="flex items-center text-sm text-muted sm:gap-1">
          <Link href="/play" className="rounded-md px-2 py-1.5 hover:bg-surface-2 hover:text-ink sm:px-3">
            Play
          </Link>
          <Link href="/leaderboard" className="rounded-md px-2 py-1.5 hover:bg-surface-2 hover:text-ink sm:px-3">
            Leaderboard
          </Link>
          <Link href="/ranks" className="hidden rounded-md px-3 py-1.5 hover:bg-surface-2 hover:text-ink sm:inline-block">
            Ranks
          </Link>
          {isAdmin(user?.username) && (
            <Link href="/admin/integrity" className="hidden rounded-md px-3 py-1.5 text-warn hover:bg-surface-2 sm:inline-block">
              Integrity
            </Link>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-1 text-sm sm:gap-3">
          {user ? (
            <>
              <Link href={`/profile/${user.username}`} aria-label={`Your profile (${user.username})`} className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-surface-2">
                <TierBadge tier={tierOf(user.rating, effectiveRd(user))} size="sm" />
                <span className="hidden font-medium sm:inline">{user.username}</span>
                <span className="hidden font-mono text-xs text-muted md:inline">{Math.round(user.rating)}</span>
              </Link>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link href="/login" className="rounded-md px-2 py-1.5 text-muted hover:text-ink sm:px-3">
                Log in
              </Link>
              <Link href="/signup" className="whitespace-nowrap rounded-md bg-accent px-2.5 py-1.5 font-medium text-accent-ink hover:bg-accent-hover sm:px-3">
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
