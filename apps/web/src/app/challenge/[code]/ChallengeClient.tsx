"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { ChallengeInfoDTO } from "@codeza/shared";
import { TierBadge } from "@/components/TierBadge";
import { call, getSocket, useSocketConnected, type CodezaSocket } from "@/lib/socket";

export function ChallengeClient({ code }: { code: string }) {
  const router = useRouter();
  const [socket, setSocket] = useState<CodezaSocket | null>(null);
  const connected = useSocketConnected(socket);
  const [info, setInfo] = useState<ChallengeInfoDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const s = getSocket();
    setSocket(s);
    const peek = () =>
      call<ChallengeInfoDTO>((ack) => s.emit("challenge:peek", code, ack))
        .then((i) => {
          setInfo(i);
          setError(null);
        })
        .catch((e: Error) => setError(e.message));
    // Already in a live match (e.g. this player accepted in another tab): go there.
    const onFound = ({ matchId }: { matchId: string }) => router.push(`/match/${matchId}`);
    if (s.connected) peek();
    s.on("connect", peek);
    s.on("match:found", onFound);
    return () => {
      s.off("connect", peek);
      s.off("match:found", onFound);
    };
  }, [code, router]);

  useEffect(() => {
    document.title = info && !info.own ? `${info.from} challenges you · Codeza` : "Challenge · Codeza";
  }, [info]);

  async function accept() {
    if (!socket) return;
    setBusy(true);
    setError(null);
    try {
      const { matchId } = await call<{ matchId: string }>((ack) => socket.emit("challenge:accept", code, ack));
      router.push(`/match/${matchId}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  if (error && !info) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-8 text-center">
        <h1 className="text-xl font-semibold">This link no longer works</h1>
        <p className="mt-2 text-sm text-muted">{error}</p>
        <Link href="/play" className="mt-6 inline-block rounded-lg bg-accent px-5 py-2.5 font-semibold text-accent-ink hover:brightness-110">
          Go to Play
        </Link>
      </section>
    );
  }

  if (!info) {
    return <p className="py-16 text-center text-sm text-muted">{connected ? "Opening the challenge…" : "Connecting…"}</p>;
  }

  if (info.own) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-8 text-center">
        <h1 className="text-xl font-semibold">This is your own challenge</h1>
        <p className="mt-2 text-sm text-muted">Send the link to a friend. The match starts as soon as they accept.</p>
        <Link href="/play" className="mt-6 inline-block rounded-lg border border-line px-5 py-2.5 text-sm hover:bg-surface-2">
          Back to Play
        </Link>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-8 text-center">
      <div className="flex justify-center">
        <TierBadge tier={info.tier} size="lg" />
      </div>
      <h1 className="mt-5 text-2xl font-semibold">
        <Link href={`/profile/${info.from}`} className="hover:underline">
          {info.from}
        </Link>{" "}
        challenges you
      </h1>
      <p className="mt-1 font-mono text-sm text-muted">
        Tier {info.tier} · {info.rating}
      </p>
      <p className="mx-auto mt-4 max-w-sm text-sm text-muted">
        A rated 1v1: 15 minutes, one Python problem, hidden tests. First to pass every test wins.
      </p>
      {error && <p className="mt-4 text-sm text-bad">{error}</p>}
      <div className="mt-8 flex justify-center gap-3">
        <button
          onClick={accept}
          disabled={busy || !connected}
          className="rounded-lg bg-accent px-8 py-3 font-semibold text-accent-ink hover:brightness-110 disabled:opacity-50"
        >
          {busy ? "Starting…" : "Accept"}
        </button>
        <Link href="/play" className="rounded-lg border border-line px-5 py-3 text-sm hover:bg-surface-2">
          Not now
        </Link>
      </div>
    </section>
  );
}
