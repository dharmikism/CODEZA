import { GAME } from "./config";

export interface AcceptedAttempt {
  userId: string;
  /** Server receive time of the accepted submission (epoch ms). */
  submittedAt: number;
  /** Total CPU time on tests flagged as "large" (ms). */
  largeRuntimeMs: number;
}

export interface WinnerDecision {
  winnerId: string | null;
  reason: "SOLVED" | "TIEBREAK_RUNTIME" | "DRAW";
}

/**
 * Decides between two accepted attempts.
 * Earlier submission wins, unless both landed within `tieWindowMs`, in which case the
 * faster runtime on large tests wins. If the runtimes are also equal (within 5% / 15 ms),
 * the earlier submission still wins; only an identical receive time *and* runtime is a draw.
 */
export function decideBetweenAccepted(
  a: AcceptedAttempt,
  b: AcceptedAttempt,
  tieWindowMs: number = GAME.tieWindowMs,
): WinnerDecision {
  const gap = Math.abs(a.submittedAt - b.submittedAt);
  if (gap > tieWindowMs) {
    return { winnerId: a.submittedAt < b.submittedAt ? a.userId : b.userId, reason: "SOLVED" };
  }
  // Runtimes within 5% (or 15 ms) of each other count as equal.
  const diff = Math.abs(a.largeRuntimeMs - b.largeRuntimeMs);
  const tolerance = Math.max(15, 0.05 * Math.max(a.largeRuntimeMs, b.largeRuntimeMs));
  if (diff <= tolerance) {
    if (gap === 0) return { winnerId: null, reason: "DRAW" };
    return { winnerId: a.submittedAt < b.submittedAt ? a.userId : b.userId, reason: "SOLVED" };
  }
  return { winnerId: a.largeRuntimeMs < b.largeRuntimeMs ? a.userId : b.userId, reason: "TIEBREAK_RUNTIME" };
}
