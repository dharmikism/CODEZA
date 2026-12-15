import "server-only";
import { prisma } from "@codeza/db";
import { conservativeRating, effectiveRd } from "@codeza/shared";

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

/**
 * Everyone who has played, ranked by conservative rating with inactivity applied
 * (the same number that sets the tier). Computed in memory: fine for an MVP-sized
 * player base; move to a materialised column when it grows.
 */
export async function rankedPlayers(): Promise<RankedPlayer[]> {
  const users = await prisma.user.findMany({
    where: { OR: [{ wins: { gt: 0 } }, { losses: { gt: 0 } }, { draws: { gt: 0 } }] },
    select: { id: true, username: true, rating: true, rd: true, volatility: true, lastRatedAt: true, wins: true, losses: true, draws: true },
  });
  const now = Date.now();
  return users
    .map((u) => {
      const rd = effectiveRd(u, now);
      return { id: u.id, username: u.username, rating: u.rating, rd, wins: u.wins, losses: u.losses, draws: u.draws, score: conservativeRating(u.rating, rd) };
    })
    .sort((a, b) => b.score - a.score || b.rating - a.rating);
}
