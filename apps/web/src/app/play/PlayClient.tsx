"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ChallengeDTO, QueueStatusDTO } from "@codeza/shared";
import { call, getSocket, useSocketConnected, type CodezaSocket } from "@/lib/socket";
import { playMatchFound, setSoundEnabled, soundEnabled, unlockSound } from "@/lib/sound";

const CLOSED_TEXT: Record<NonNullable<ChallengeDTO["reason"]>, string> = {
  cancelled: "Link cancelled.",
  expired: "The link expired. Create a new one.",
  started: "You started another match, so the link was closed.",
};

export function PlayClient() {
  const router = useRouter();
  const [socket, setSocket] = useState<CodezaSocket | null>(null);
  const connected = useSocketConnected(socket);
  const [status, setStatus] = useState<QueueStatusDTO>({ state: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [sound, setSound] = useState(true);
  useEffect(() => setSound(soundEnabled()), []);
  const [challenge, setChallenge] = useState<ChallengeDTO | null>(null);
  const [challengeNote, setChallengeNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const matched = useRef(false);
  const searching = useRef(false);
  searching.current = status.state === "searching";
  const challengeCode = useRef<string | null>(null);
  challengeCode.current = challenge?.state === "open" ? challenge.code : null;

  useEffect(() => {
    const s = getSocket();
    setSocket(s);
    const onFound = ({ matchId }: { matchId: string }) => {
      matched.current = true;
      document.title = "⚔️ Match found! · Codeza";
      playMatchFound();
      router.push(`/match/${matchId}`);
    };
    const onStatus = (q: QueueStatusDTO) => setStatus(q);
    const onChallenge = (c: ChallengeDTO) => {
      if (matched.current || c.code !== challengeCode.current || c.state !== "closed") return;
      setChallenge(null);
      if (c.reason) setChallengeNote(CLOSED_TEXT[c.reason]);
    };
    // The server drops a link when its creator has no connection left.
    const onDisconnect = () => {
      if (searching.current && !matched.current) {
        setStatus({ state: "idle" });
        setError("Connection lost. Find a match again once you reconnect.");
      }
      if (!challengeCode.current) return;
      setChallenge(null);
      setChallengeNote("Connection lost, so the link stopped working. Create a new one.");
    };
    s.on("match:found", onFound);
    s.on("queue:status", onStatus);
    s.on("challenge:status", onChallenge);
    s.on("disconnect", onDisconnect);
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => {
      s.off("match:found", onFound);
      s.off("queue:status", onStatus);
      s.off("challenge:status", onChallenge);
      s.off("disconnect", onDisconnect);
      clearInterval(tick);
      if (searching.current && !matched.current) s.emit("queue:leave", () => {});
      if (challengeCode.current && !matched.current) s.emit("challenge:cancel");
    };
  }, [router]);

  async function join() {
    if (!socket) return;
    unlockSound(); // inside the click, so the chime may play later
    setError(null);
    try {
      setStatus(await call<QueueStatusDTO>((ack) => socket.emit("queue:join", ack)));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function leave() {
    if (!socket) return;
    await call((ack) => socket.emit("queue:leave", ack)).catch(() => {});
    setStatus({ state: "idle" });
  }

  async function createChallenge() {
    if (!socket) return;
    unlockSound();
    setChallengeNote(null);
    setCopied(false);
    try {
      setChallenge(await call<ChallengeDTO>((ack) => socket.emit("challenge:create", ack)));
    } catch (e) {
      setChallengeNote((e as Error).message);
    }
  }

  function cancelChallenge() {
    challengeCode.current = null; // ignore the server echo of this cancel
    socket?.emit("challenge:cancel");
    setChallenge(null);
    setChallengeNote(null);
  }

  const link = challenge && typeof window !== "undefined" ? `${window.location.origin}/challenge/${challenge.code}` : "";
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      (document.getElementById("challenge-link") as HTMLInputElement | null)?.select();
    }
  }

  const elapsed = status.since ? Math.max(0, Math.floor((now - status.since) / 1000)) : 0;
  useEffect(() => {
    if (!matched.current) document.title = status.state === "searching" ? `Searching… ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")} · Codeza` : "Play · Codeza";
  }, [status.state, elapsed]);

  const linkLeft = challenge ? Math.max(0, Math.ceil((challenge.expiresAt - now) / 1000)) : 0;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-line bg-surface p-10">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent to-transparent" />
      <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 h-48 w-96 -translate-x-1/2 rounded-full bg-accent/10 blur-3xl" />
      <div className="flex flex-col items-center text-center">
        {status.state === "searching" ? (
          <>
            <div className="pulse-ring relative grid h-28 w-28 place-items-center rounded-full bg-accent/10">
              <span className="font-mono text-3xl font-semibold text-accent">
                {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
              </span>
            </div>
            <h1 className="mt-8 text-3xl font-bold">Looking for an opponent…</h1>
            <p className="mt-2 text-sm text-muted">
              Rating window ±{status.window ?? 100} · {status.playersInQueue ?? 1} in queue
            </p>
            <p className="mt-1 text-xs text-muted">The rating range widens every five seconds.</p>
            <button onClick={leave} className="mt-8 rounded-lg border border-line px-5 py-2.5 text-sm hover:bg-surface-2">
              Cancel
            </button>
          </>
        ) : (
          <>
            <p className="relative text-xs font-medium text-accent">Ranked · 1v1 · Python</p>
            <h1 className="relative mt-2 text-4xl font-bold">Ready to race?</h1>
            <p className="relative mt-3 max-w-md text-sm text-muted">
              15 minutes, one problem, hidden tests. First to pass every test wins. Pasting from outside the editor is off, and tab switches are logged.
            </p>
            <button
              onClick={join}
              disabled={!connected}
              className="relative mt-8 rounded-xl bg-accent px-10 py-3.5 text-lg font-semibold text-accent-ink shadow-lg shadow-accent/25 transition hover:-translate-y-0.5 hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
            >
              {connected ? "Find match" : "Connecting…"}
            </button>
          </>
        )}
        {error && <p className="mt-4 text-sm text-bad">{error}</p>}
        {!connected && socket && (
          <p className="mt-4 text-xs text-faint">Can&apos;t reach the match server. Retrying…</p>
        )}

        <div className="mt-8 w-full max-w-md border-t border-line pt-6">
          {challenge ? (
            <div className="text-left">
              <p className="text-sm font-medium">Send this link to a friend</p>
              <p className="mt-0.5 text-xs text-muted">
                The rated match starts as soon as they accept. Keep this page open · link works for{" "}
                <span className="font-mono tabular-nums">
                  {Math.floor(linkLeft / 60)}:{String(linkLeft % 60).padStart(2, "0")}
                </span>
              </p>
              <div className="mt-3 flex gap-2">
                <input
                  id="challenge-link"
                  readOnly
                  value={link}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Challenge link"
                  className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2 font-mono text-xs outline-none focus:border-accent"
                />
                <button onClick={copyLink} className="rounded-lg bg-surface-2 px-3 py-2 text-sm hover:bg-line">
                  {copied ? "Copied" : "Copy"}
                </button>
                <button onClick={cancelChallenge} className="rounded-lg px-2 py-2 text-sm text-faint hover:text-ink">
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <button
                onClick={createChallenge}
                disabled={!connected}
                className="rounded-lg border border-line px-5 py-2.5 text-sm hover:bg-surface-2 disabled:opacity-50"
              >
                Challenge a friend
              </button>
              <p className="mt-2 text-xs text-faint">{challengeNote ?? "Get a link that starts a rated match with whoever opens it."}</p>
            </>
          )}
        </div>

        <button
          type="button"
          aria-pressed={sound}
          onClick={() => {
            setSoundEnabled(!sound);
            setSound(!sound);
            if (!sound) unlockSound();
          }}
          className="mt-6 text-xs text-faint hover:text-ink"
          title="Plays a short chime when an opponent is found"
        >
          Sound when a match is found: {sound ? "on" : "off"}
        </button>
      </div>
    </section>
  );
}
