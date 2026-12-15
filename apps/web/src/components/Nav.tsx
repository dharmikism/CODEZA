import Link from "next/link";
import { effectiveRd, tierOf } from "@codeza/shared";
import { getCurrentUser } from "@/lib/auth";
import { TierBadge } from "./TierBadge";
import { LogoutButton } from "./LogoutButton";

export async function Nav() {
  const user = await getCurrentUser();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-accent font-mono text-sm font-bold text-accent-ink">Z</span>
          <span>codeza</span>
        </Link>
        <nav className="flex items-center gap-1 text-sm text-muted">
          <Link href="/play" className="rounded-md px-3 py-1.5 hover:bg-surface-2 hover:text-ink">
            Play
          </Link>
          <Link href="/leaderboard" className="rounded-md px-3 py-1.5 hover:bg-surface-2 hover:text-ink">
            Leaderboard
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          {user ? (
            <>
              <Link href={`/profile/${user.username}`} className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-surface-2">
                <TierBadge tier={tierOf(user.rating, effectiveRd(user))} size="sm" />
                <span className="font-medium">{user.username}</span>
                <span className="font-mono text-xs text-muted">{Math.round(user.rating)}</span>
              </Link>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link href="/login" className="rounded-md px-3 py-1.5 text-muted hover:text-ink">
                Log in
              </Link>
              <Link href="/signup" className="rounded-md bg-accent px-3 py-1.5 font-medium text-accent-ink hover:brightness-110">
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
