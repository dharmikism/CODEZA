import Link from "next/link";
import { effectiveRd, tierOf } from "@codeza/shared";
import { getCurrentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { TierBadge } from "./TierBadge";
import { Brand } from "./Brand";
import { NavLinks } from "./NavLinks";
import { LogoutButton } from "./LogoutButton";

export async function Nav() {
  const user = await getCurrentUser();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-2 sm:gap-7 sm:px-6 lg:gap-12">
        <Brand />
        <NavLinks admin={isAdmin(user?.username)} />
        <div className="ml-auto flex min-w-0 items-center gap-0 whitespace-nowrap text-xs sm:gap-2 sm:text-sm">
          {user ? (
            <>
              <Link href={`/profile/${user.username}`} aria-label={`Your profile (${user.username})`} className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1 hover:bg-surface-2">
                <TierBadge tier={tierOf(user.rating, effectiveRd(user))} size="sm" />
                <span className="hidden truncate font-medium sm:inline">{user.username}</span>
                <span className="hidden font-mono text-xs text-muted lg:inline">{Math.round(user.rating)}</span>
              </Link>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link href="/login" className="rounded-md px-2 py-1.5 text-muted hover:text-ink sm:px-3">
                Log in
              </Link>
              <Link href="/signup" className="whitespace-nowrap rounded bg-ink px-2.5 py-1.5 font-bold text-bg hover:bg-accent sm:px-4">
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
