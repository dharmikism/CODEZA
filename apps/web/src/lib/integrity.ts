import type { AntiCheatType } from "@codeza/db";

export interface IntegrityEvent {
  type: AntiCheatType;
  data: unknown;
  clientAt: Date;
}

export interface IntegritySummary {
  pastes: number;
  pastedChars: number;
  largeInserts: number;
  tabSwitches: number;
  hiddenMs: number;
  flagged: boolean;
}

/** Thresholds above which a player's match is "worth a look". Logging only: nothing is enforced. */
export const INTEGRITY_THRESHOLDS = { pastedChars: 200, largeInserts: 0, hiddenMs: 60_000, tabSwitches: 5 } as const;

/** Summarises one player's anti-cheat log for one match. `matchEnd` closes a tab that was still hidden. */
export function integrity(events: IntegrityEvent[], matchEnd: number): IntegritySummary {
  let pastes = 0;
  let pastedChars = 0;
  let largeInserts = 0;
  let tabSwitches = 0;
  let hiddenMs = 0;
  let hiddenSince: number | null = null;
  for (const e of [...events].sort((a, b) => a.clientAt.getTime() - b.clientAt.getTime())) {
    const data = (e.data ?? {}) as { chars?: number };
    if (e.type === "PASTE") {
      pastes++;
      pastedChars += Number(data.chars ?? 0) || 0;
    } else if (e.type === "LARGE_INSERT") largeInserts++;
    else if (e.type === "TAB_HIDDEN") {
      tabSwitches++;
      hiddenSince ??= e.clientAt.getTime();
    } else if (e.type === "TAB_VISIBLE" && hiddenSince !== null) {
      hiddenMs += e.clientAt.getTime() - hiddenSince;
      hiddenSince = null;
    }
  }
  if (hiddenSince !== null) hiddenMs += Math.max(0, matchEnd - hiddenSince);
  const t = INTEGRITY_THRESHOLDS;
  const flagged = pastedChars > t.pastedChars || largeInserts > t.largeInserts || hiddenMs > t.hiddenMs || tabSwitches > t.tabSwitches;
  return { pastes, pastedChars, largeInserts, tabSwitches, hiddenMs, flagged };
}

/** Sort key for the review queue: roughly "how much of the solution could have come from elsewhere". */
export function suspicion(s: IntegritySummary): number {
  return s.pastedChars + s.largeInserts * 300 + s.hiddenMs / 1000 + s.tabSwitches * 10;
}
