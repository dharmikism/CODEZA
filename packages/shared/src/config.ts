/** Game-wide tunables. Server-side values can be overridden via env in apps/realtime. */
export const GAME = {
  defaultRating: 1500,
  defaultRd: 350,
  defaultVolatility: 0.06,
  /** Two accepted submissions this close (by server receive time) are tie-broken on runtime. */
  tieWindowMs: 2000,
  /** Matchmaking: initial rating window, growth per step, and step interval. */
  queueInitialWindow: 100,
  queueWindowGrowth: 50,
  queueWindowGrowthEveryMs: 5000,
  /** Minimum ms between submissions per player (spam guard). */
  submitCooldownMs: 3000,
} as const;

export const LANGUAGES = ["python"] as const;
export type Language = (typeof LANGUAGES)[number];
