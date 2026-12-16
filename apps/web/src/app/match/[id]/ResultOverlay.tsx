"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { MatchResultDTO, RematchStatusDTO } from "@codeza/shared";
import { TierBadge } from "@/components/TierBadge";

export function rematchClosedText(reason: RematchStatusDTO["reason"], opponent: string): string {
  switch (reason) {
    case "declined":
      return "The rematch was declined.";
    case "left":
      return `${opponent} left, so the rematch is off.`;
    case "expired":
      return "The rematch window has closed.";
    default:
      return "The rematch couldn't start.";
  }
}

const REASON: Record<MatchResultDTO["endReason"], string> = {
  SOLVED: "First to pass every hidden test",
  TIEBREAK_RUNTIME: "Both solved within 2 seconds: decided by runtime on the large tests",
  TIMEOUT: "Time ran out with no accepted solution",
  FORFEIT: "A player forfeited",
  DISCONNECT: "A player left the match",
  DRAW: "Dead heat: same time, same runtime",
  ABORTED: "Match aborted: no rating change",
};

export function ResultOverlay({
  result,
  userId,
  matchId,
  onClose,
  rematch,
  opponentName,
  onRematch,
  onDeclineRematch,
  serverNow,
}: {
  result: MatchResultDTO;
  userId: string;
  matchId: string;
  onClose: () => void;
  rematch: RematchStatusDTO | null;
  opponentName: string;
  onRematch: () => void;
  onDeclineRematch: () => void;
  /** Server-corrected clock, for the offer countdown. */
  serverNow: number;
}) {
  const me = result.players.find((p) => p.userId === userId) ?? result.players[0];
  const headline =
    result.endReason === "ABORTED" ? "Aborted" : me.result === "WIN" ? "Victory" : me.result === "LOSS" ? "Defeat" : "Draw";
  const dialog = useRef<HTMLDivElement>(null);
  // The parent re-renders every clock tick with a new onClose; read it through a ref so the effect runs once.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Modal behaviour: focus moves into the dialog, Tab stays inside, Escape closes, focus returns on close.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    dialog.current?.querySelector<HTMLElement>("a, button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
        return;
      }
      if (e.key !== "Tab" || !dialog.current) return;
      const items = [...dialog.current.querySelectorAll<HTMLElement>("a, button")];
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      } else if (!dialog.current.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      before?.focus?.();
    };
  }, []);

  const won = me.result === "WIN" && result.endReason !== "ABORTED";
  const tone = won
    ? "bg-gradient-to-r from-accent to-[#ffc24b] bg-clip-text text-transparent"
    : me.result === "LOSS" ? "text-bad" : "text-ink";
  const glow = won ? "bg-accent/25" : me.result === "LOSS" ? "bg-bad/15" : "bg-white/5";

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="result-headline"
        aria-describedby="result-reason"
        className="rise relative w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-surface p-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div aria-hidden className={`pointer-events-none absolute -top-20 left-1/2 h-40 w-80 -translate-x-1/2 rounded-full blur-3xl ${glow}`} />
        <p id="result-headline" className={`relative text-center font-display text-5xl font-bold tracking-tight ${tone}`}>{headline}</p>
        <p id="result-reason" className="mt-2 text-center text-sm text-muted">
          {REASON[result.endReason]}
        </p>

        <div className="mt-6 space-y-2">
          {result.players.map((p) => {
            const delta = p.ratingAfter - p.ratingBefore;
            const tierChanged = p.tierAfter !== p.tierBefore;
            return (
              <div
                key={p.userId}
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${p.userId === userId ? "border-accent/30 bg-accent/5" : "border-line bg-surface-2"}`}
              >
                <TierBadge tier={p.tierAfter} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {p.username}
                    {p.userId === userId && <span className="text-xs text-faint"> (you)</span>}
                    {result.winnerId === p.userId && <span className="ml-2 rounded border border-line px-1.5 py-0.5 text-[11px] text-muted">winner</span>}
                  </p>
                  <p className="text-xs text-muted">
                    {p.solvedAt ? `solved${p.largeRuntimeMs !== null ? ` · ${p.largeRuntimeMs} ms on large tests` : ""}` : "not solved"}
                    {tierChanged && (
                      <span className="ml-1">
                        · tier {p.tierBefore} → <span className="text-ink">{p.tierAfter}</span>
                      </span>
                    )}
                  </p>
                </div>
                <div className="text-right font-mono">
                  <p className="text-sm">{Math.round(p.ratingAfter)}</p>
                  <p className={`text-xs ${delta > 0.5 ? "text-good" : delta < -0.5 ? "text-bad" : "text-faint"}`}>
                    {delta >= 0 ? "+" : ""}
                    {Math.round(delta)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {result.endReason !== "ABORTED" && (
          <RematchBar
            rematch={rematch}
            opponentName={opponentName}
            onRematch={onRematch}
            onDecline={onDeclineRematch}
            secsLeft={rematch?.expiresAt ? Math.max(0, Math.ceil((rematch.expiresAt - serverNow) / 1000)) : null}
          />
        )}

        <div className="mt-4 flex gap-2">
          <Link href="/play" className="flex-1 rounded-lg bg-accent py-2.5 text-center font-medium text-accent-ink hover:bg-accent-hover">
            Play again
          </Link>
          <Link href={`/matches/${matchId}`} className="flex-1 rounded-lg border border-line py-2.5 text-center hover:bg-surface-2">
            Match summary
          </Link>
          <button onClick={onClose} className="rounded-lg border border-line px-4 py-2.5 text-sm text-muted hover:bg-surface-2">
            Review code
          </button>
        </div>
      </div>
    </div>
  );
}

function RematchBar({
  rematch,
  opponentName,
  onRematch,
  onDecline,
  secsLeft,
}: {
  rematch: RematchStatusDTO | null;
  opponentName: string;
  onRematch: () => void;
  onDecline: () => void;
  secsLeft: number | null;
}) {
  const btn = "shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium";
  const left = secsLeft !== null && <span className="font-mono text-xs text-faint"> · {secsLeft}s</span>;
  let body: React.ReactNode;
  if (rematch?.state === "offered") {
    body = (
      <>
        <p className="min-w-0 flex-1">
          <span className="font-medium">{opponentName}</span> wants a rematch{left}
        </p>
        <button onClick={onRematch} className={`${btn} bg-accent text-accent-ink hover:bg-accent-hover`}>
          Accept
        </button>
        <button onClick={onDecline} className={`${btn} border border-line hover:bg-surface`}>
          Decline
        </button>
      </>
    );
  } else if (rematch?.state === "waiting") {
    body = (
      <>
        <p className="min-w-0 flex-1 text-muted">
          Waiting for {opponentName} to accept{left}
        </p>
        <button onClick={onDecline} className={`${btn} border border-line hover:bg-surface`}>
          Cancel
        </button>
      </>
    );
  } else if (rematch?.state === "starting") {
    body = <p className="flex-1 text-accent">Starting the rematch…</p>;
  } else if (rematch?.state === "closed") {
    body = <p className="flex-1 text-muted">{rematchClosedText(rematch.reason, opponentName)}</p>;
  } else {
    body = (
      <>
        <p className="min-w-0 flex-1 text-muted">Same opponent, new problem, rated.</p>
        <button onClick={onRematch} className={`${btn} border border-accent/50 text-accent hover:bg-accent/10`}>
          Rematch
        </button>
      </>
    );
  }
  return <div className="mt-6 flex min-h-12 items-center gap-2 rounded-xl border border-line bg-surface-2 px-4 py-2 text-sm">{body}</div>;
}
