"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { resetSocket } from "@/lib/socket";

/** Only same-origin paths: blocks "//evil.com", "/\\evil.com" and absolute URLs. */
function safeNext(next: string | null): string {
  if (!next) return "/play";
  try {
    const url = new URL(next, window.location.origin);
    if (url.origin !== window.location.origin) return "/play";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/play";
  }
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = Object.fromEntries(new FormData(e.currentTarget));
    let res: Response;
    try {
      res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
    } catch {
      setError("Can't reach the server. Check your connection and try again.");
      setBusy(false);
      return;
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error ?? "Something went wrong");
      setBusy(false);
      return;
    }
    resetSocket();
    // Full navigation: drops router-cache entries prefetched while logged out (which redirect to /login).
    window.location.assign(safeNext(params.get("next")));
  }

  const input = "w-full rounded-lg border border-line bg-surface-2 px-3 py-2.5 outline-none focus:border-accent";
  return (
    <main className="mx-auto flex max-w-sm flex-col px-4 py-20">
      <h1 className="text-2xl font-semibold">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
      <p className="mt-1 text-sm text-muted">
        {mode === "login" ? "Log in to queue for a match." : "Everyone starts at rank Y. Win to climb."}
      </p>
      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        {mode === "signup" ? (
          <>
            <label className="block text-sm">
              <span className="mb-1.5 block text-muted">Username</span>
              <input name="username" required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" autoComplete="username" className={input} />
            </label>
            <label className="block text-sm">
              <span className="mb-1.5 block text-muted">Email</span>
              <input name="email" type="email" required autoComplete="email" className={input} />
            </label>
          </>
        ) : (
          <label className="block text-sm">
            <span className="mb-1.5 block text-muted">Username or email</span>
            <input name="login" required autoComplete="username" className={input} />
          </label>
        )}
        <label className="block text-sm">
          <span className="mb-1.5 block text-muted">Password</span>
          <input
            name="password"
            type="password"
            required
            minLength={mode === "signup" ? 8 : 1}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            className={input}
          />
        </label>
        {error && <p className="rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-accent py-2.5 font-semibold text-accent-ink hover:brightness-110 disabled:opacity-60">
          {busy ? "…" : mode === "login" ? "Log in" : "Sign up"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        {mode === "login" ? (
          <>
            New here?{" "}
            <Link href="/signup" className="text-accent hover:underline">
              Create an account
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link href="/login" className="text-accent hover:underline">
              Log in
            </Link>
          </>
        )}
      </p>
    </main>
  );
}
