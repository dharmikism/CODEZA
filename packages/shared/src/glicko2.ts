/**
 * Glicko-2 (Glickman, 2012), one rating period per match.
 * Ratings are in the Glicko-1 scale (1500 / 350); conversion happens internally.
 */
const SCALE = 173.7178;
const TAU = 0.5;
const EPS = 1e-6;
const MIN_RD = 30;
const MAX_RD = 350;

export interface GlickoPlayer {
  rating: number;
  rd: number;
  volatility: number;
}

/** score: 1 win, 0.5 draw, 0 loss (from `player`'s perspective). */
export function glicko2Update(player: GlickoPlayer, opponent: GlickoPlayer, score: number): GlickoPlayer {
  const mu = (player.rating - 1500) / SCALE;
  const phi = player.rd / SCALE;
  const sigma = player.volatility;
  const muJ = (opponent.rating - 1500) / SCALE;
  const phiJ = opponent.rd / SCALE;

  const g = 1 / Math.sqrt(1 + (3 * phiJ * phiJ) / (Math.PI * Math.PI));
  const E = 1 / (1 + Math.exp(-g * (mu - muJ)));
  const v = 1 / (g * g * E * (1 - E));
  const delta = v * g * (score - E);

  // Volatility via the Illinois algorithm.
  const a = Math.log(sigma * sigma);
  const f = (x: number) => {
    const ex = Math.exp(x);
    const num = ex * (delta * delta - phi * phi - v - ex);
    const den = 2 * Math.pow(phi * phi + v + ex, 2);
    return num / den - (x - a) / (TAU * TAU);
  };
  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v) {
    B = Math.log(delta * delta - phi * phi - v);
  } else {
    let k = 1;
    while (f(a - k * TAU) < 0) k++;
    B = a - k * TAU;
  }
  let fA = f(A);
  let fB = f(B);
  for (let i = 0; i < 100 && Math.abs(B - A) > EPS; i++) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA = fA / 2;
    }
    B = C;
    fB = fC;
  }
  const newSigma = Math.exp(A / 2);

  const phiStar = Math.sqrt(phi * phi + newSigma * newSigma);
  const newPhi = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const newMu = mu + newPhi * newPhi * g * (score - E);

  return {
    rating: newMu * SCALE + 1500,
    rd: Math.min(MAX_RD, Math.max(MIN_RD, newPhi * SCALE)),
    volatility: newSigma,
  };
}

/** Length of one Glicko-2 rating period for inactivity purposes. */
export const RATING_PERIOD_MS = 24 * 60 * 60 * 1000;

/**
 * Glicko-2 step 6 for periods without games: uncertainty grows while a player is inactive,
 * phi' = sqrt(phi² + periods·sigma²), capped at the starting RD.
 */
export function inflateRd(rd: number, volatility: number, periods: number): number {
  if (periods <= 0) return rd;
  const phi = rd / SCALE;
  return Math.min(MAX_RD, Math.sqrt(phi * phi + periods * volatility * volatility) * SCALE);
}

/** RD as of `now`, given when the player was last rated. */
export function effectiveRd(p: { rd: number; volatility: number; lastRatedAt: Date | null }, now = Date.now()): number {
  if (!p.lastRatedAt) return p.rd;
  return inflateRd(p.rd, p.volatility, (now - p.lastRatedAt.getTime()) / RATING_PERIOD_MS);
}

/** Probability that `a` beats `b`. */
export function winProbability(a: GlickoPlayer, b: GlickoPlayer): number {
  const phi = Math.sqrt(a.rd * a.rd + b.rd * b.rd) / SCALE;
  const g = 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
  return 1 / (1 + Math.exp((-g * (a.rating - b.rating)) / SCALE));
}
