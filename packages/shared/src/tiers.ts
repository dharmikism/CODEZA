/**
 * Ranks run from Z (lowest) to A (highest). They are derived from the Glicko-2
 * *conservative* rating (rating - 2·RD), so a new player (1500 ± 350 → 800)
 * starts near the bottom and climbs as the system becomes confident.
 *
 *   Z: < 800
 *   Y..B: 24 bands of 75 points from 800 to 2600
 *   A: >= 2600
 */
export const TIER_LETTERS = "ZYXWVUTSRQPONMLKJIHGFEDCBA".split("");
export const TIER_FLOOR = 800;
export const TIER_CEIL = 2600;
export const TIER_STEP = 75;

export function conservativeRating(rating: number, rd: number): number {
  return rating - 2 * rd;
}

export function tierIndex(rating: number, rd: number): number {
  const c = conservativeRating(rating, rd);
  if (c < TIER_FLOOR) return 0;
  if (c >= TIER_CEIL) return TIER_LETTERS.length - 1;
  return 1 + Math.floor((c - TIER_FLOOR) / TIER_STEP);
}

export function tierOf(rating: number, rd: number): string {
  return TIER_LETTERS[tierIndex(rating, rd)];
}

/** Progress (0..1) through the current tier band; 1 for the top tier. */
export function tierProgress(rating: number, rd: number): number {
  const i = tierIndex(rating, rd);
  const c = conservativeRating(rating, rd);
  if (i === TIER_LETTERS.length - 1) return 1;
  if (i === 0) return Math.max(0, Math.min(1, (c - (TIER_FLOOR - TIER_STEP * 4)) / (TIER_STEP * 4)));
  const lo = TIER_FLOOR + (i - 1) * TIER_STEP;
  return (c - lo) / TIER_STEP;
}

/** A hue per tier for UI badges: Z is grey-blue, A is gold. */
export function tierColor(letter: string): string {
  const i = TIER_LETTERS.indexOf(letter);
  if (i >= 25) return "#f5c542";
  if (i >= 22) return "#ff7a59";
  if (i >= 18) return "#c77dff";
  if (i >= 13) return "#4dabf7";
  if (i >= 7) return "#38d9a9";
  return "#9aa5b1";
}

/** Conservative-rating range of tier index i: [min, max). null means unbounded. */
export function tierRange(i: number): { min: number | null; max: number | null } {
  if (i <= 0) return { min: null, max: TIER_FLOOR };
  if (i >= TIER_LETTERS.length - 1) return { min: TIER_CEIL, max: null };
  const min = TIER_FLOOR + (i - 1) * TIER_STEP;
  return { min, max: min + TIER_STEP };
}
