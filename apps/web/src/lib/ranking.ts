import "server-only";
import { prisma } from "@codeza/db";
import { TIER_LETTERS, conservativeRating, effectiveRd, tierIndex } from "@codeza/shared";

export interface RankedPlayer {
  id: string;
  username: string;
  rating: number;
  /** RD including growth from inactivity. */
  rd: number;
  wins: number;
  losses: number;
  draws: number;
  score: number;
}

const hasPlayed = { OR: [{ wins: { gt: 0 } }, { losses: { gt: 0 } }, { draws: { gt: 0 } }] };
const ratingFields = { rating: true, rd: true, volatility: true, lastRatedAt: true } as const;

type Standing = Pick<RankedPlayer, "username" | "score" | "rating">;

// Equal ratings are common after a first match. Break ties the same way on every page.
export function compareStandings(a: Standing, b: Standing) {
  return b.score - a.score || b.rating - a.rating || a.username.localeCompare(b.username, "en");
}

/** Count players ahead of a profile without sorting the whole leaderboard. */
export async function leaderboardPosition(player: Pick<RankedPlayer, "username" | "rating" | "rd">, now: number) {
  const standing = { ...player, score: conservativeRating(player.rating, player.rd) };
  // A player's conservative rating cannot exceed their raw rating.
  const candidates = await prisma.user.findMany({
    where: { ...hasPlayed, username: { not: player.username }, rating: { gte: standing.score } },
    select: { ...ratingFields, username: true },
  });
  let position = 1;
  for (const candidate of candidates) {
    const score = conservativeRating(candidate.rating, effectiveRd(candidate, now));
    if (compareStandings({ username: candidate.username, rating: candidate.rating, score }, standing) < 0) position++;
  }
  return position;
}

export async function tierCounts(now: number) {
  const users = await prisma.user.findMany({ where: hasPlayed, select: ratingFields });
  const counts = new Array<number>(TIER_LETTERS.length).fill(0);
  for (const user of users) counts[tierIndex(user.rating, effectiveRd(user, now))]++;
  return counts;
}

/**
 * Everyone who has played, ranked by conservative rating with inactivity applied
 * (the same number that sets the tier). Computed in memory: fine for an MVP-sized
 * player base; move to a materialised column when it grows.
 */
export async function rankedPlayers(): Promise<RankedPlayer[]> {
  const users = await prisma.user.findMany({
    where: hasPlayed,
    select: { ...ratingFields, id: true, username: true, wins: true, losses: true, draws: true },
  });
  const now = Date.now();
  return users
    .map((u) => {
      const rd = effectiveRd(u, now);
      return { id: u.id, username: u.username, rating: u.rating, rd, wins: u.wins, losses: u.losses, draws: u.draws, score: conservativeRating(u.rating, rd) };
    })
    .sort(compareStandings);
}
