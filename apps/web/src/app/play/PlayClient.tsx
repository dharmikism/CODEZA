"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { QueueStatusDTO } from "@codeza/shared";
import { call, getSocket, useSocketConnected, type CodezaSocket } from "@/lib/socket";
import { playMatchFound, setSoundEnabled, soundEnabled, unlockSound } from "@/lib/sound";

export function PlayClient() {
  const router = useRouter();
  const [socket, setSocket] = useState<CodezaSocket | null>(null);
  const connected = useSocketConnected(socket);
  const [status, setStatus] = useState<QueueStatusDTO>({ state: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [sound, setSound] = useState(true);
  useEffect(() => setSound(soundEnabled()), []);
  const matched = useRef(false);
  const searching = useRef(false);
  searching.current = status.state === "searching";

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
    s.on("match:found", onFound);
    s.on("queue:status", onStatus);
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => {
      s.off("match:found", onFound);
      s.off("queue:status", onStatus);
      clearInterval(tick);
      if (searching.current && !matched.current) s.emit("queue:leave", () => {});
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

  const elapsed = status.since ? Math.max(0, Math.floor((now - status.since) / 1000)) : 0;
  useEffect(() => {
    if (!matched.current) document.title = status.state === "searching" ? `Searching… ${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")} · Codeza` : "Play · Codeza";
  }, [status.state, elapsed]);

  return (
    <section className="relative overflow-hidden rounded-2xl border border-line bg-surface p-10">
      <div className="flex flex-col items-center text-center">
        {status.state === "searching" ? (
          <>
            <div className="pulse-ring relative grid h-28 w-28 place-items-center rounded-full bg-accent/10">
              <span className="font-mono text-3xl font-semibold text-accent">
                {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
              </span>
            </div>
            <h1 className="mt-8 text-2xl font-semibold">Looking for an opponent…</h1>
            <p className="mt-2 text-sm text-muted">
              Rating window ±{status.window ?? 100} · {status.playersInQueue ?? 1} in queue
            </p>
            <p className="mt-1 text-xs text-faint">Testing alone? Open a second account in a private window and queue there too.</p>
            <button onClick={leave} className="mt-8 rounded-lg border border-line px-5 py-2.5 text-sm hover:bg-surface-2">
              Cancel
            </button>
          </>
        ) : (
          <>
            <div className="grid h-28 w-28 place-items-center rounded-full border border-line bg-surface-2">
              <span className="font-mono text-4xl font-bold text-accent">1v1</span>
            </div>
            <h1 className="mt-8 text-2xl font-semibold">Ranked match</h1>
            <p className="mt-2 max-w-md text-sm text-muted">
              15 minutes, one Python problem, hidden tests. First to pass every test wins. Paste events and tab switches are logged.
            </p>
            <button
              onClick={join}
              disabled={!connected}
              className="mt-8 rounded-lg bg-accent px-8 py-3 font-semibold text-accent-ink hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {connected ? "Find match" : "Connecting…"}
            </button>
          </>
        )}
        {error && <p className="mt-4 text-sm text-bad">{error}</p>}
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
        {!connected && socket && (
          <p className="mt-4 text-xs text-faint">Can&apos;t reach the match server. Is `npm run dev` running?</p>
        )}
      </div>
    </section>
  );
}
