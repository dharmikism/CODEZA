import "server-only";
import { Prisma, prisma } from "@codeza/db";

interface Difficulty {
  difficulty: number;
  solved: number;
  total: number;
}

interface Career {
  uniqueSolved: number;
  ratedSolved: number;
  averageSolveMs: number | null;
  fastestSolveMs: number | null;
  peakRating: number | null;
  winStreak: number;
  bestWinStreak: number;
  byDifficulty: Difficulty[] | null;
}

// Keep the lifetime calculation in PostgreSQL. The profile's match list and
// rating chart are paginated, so neither can represent a player's full record.
export function profileStatsQuery(userId: string) {
  return Prisma.sql`
    WITH rated AS (
      SELECT p."problemId", p."solvedAt", p.result,
             GREATEST(p."ratingBefore", p."ratingAfter") AS peak,
             -- The match server records the receipt time of the first accepted
             -- submission in solvedAt, even for the loser of a runtime tiebreak.
             EXTRACT(EPOCH FROM (p."solvedAt" - m."startedAt")) * 1000 AS elapsed,
             -- Counting backwards, each loss or draw separates two runs.
             COUNT(*) FILTER (WHERE p.result <> 'WIN') OVER (
               ORDER BY m."finishedAt" DESC, m.id DESC
             ) AS breaks
      FROM "MatchPlayer" p
      JOIN "Match" m ON m.id = p."matchId"
      WHERE p."userId" = ${userId} AND m.status = 'FINISHED' AND p."ratingAfter" IS NOT NULL
    ), streaks AS (
      SELECT breaks, COUNT(*)::int AS wins FROM rated WHERE result = 'WIN' GROUP BY breaks
    ), solved AS (
      SELECT "problemId" FROM rated WHERE "solvedAt" IS NOT NULL
      UNION
      SELECT c."problemId" FROM "DailySolve" d
      JOIN "DailyChallenge" c ON c.day = d.day
      WHERE d."userId" = ${userId}
    ), library AS (
      SELECT p.difficulty, COUNT(s."problemId") AS solved, COUNT(*) AS total
      FROM "Problem" p LEFT JOIN solved s ON s."problemId" = p.id
      WHERE p.status = 'ACCEPTED' AND EXISTS (
        SELECT 1 FROM "TestCase" t WHERE t."problemId" = p.id AND NOT t."isSample"
      )
      GROUP BY p.difficulty
    )
    SELECT (SELECT COUNT(*)::int FROM solved) AS "uniqueSolved",
           COUNT("solvedAt")::int AS "ratedSolved",
           (AVG(elapsed) FILTER (WHERE elapsed >= 0))::float8 AS "averageSolveMs",
           (MIN(elapsed) FILTER (WHERE elapsed >= 0))::float8 AS "fastestSolveMs",
           MAX(peak)::float8 AS "peakRating",
           COALESCE((SELECT wins FROM streaks WHERE breaks = 0), 0) AS "winStreak",
           COALESCE((SELECT MAX(wins) FROM streaks), 0) AS "bestWinStreak",
           (SELECT json_agg(library) FROM library) AS "byDifficulty"
    FROM rated
  `;
}

export function profileStatsFromRow(row: Career, currentRating: number) {
  return {
    ...row,
    peakRating: Math.max(currentRating, row.peakRating ?? currentRating),
    byDifficulty: Array.from({ length: 5 }, (_, i) =>
      row.byDifficulty?.find((level) => level.difficulty === i + 1) ??
      { difficulty: i + 1, solved: 0, total: 0 },
    ),
  };
}

/** Unique solves include retired problems. Difficulty progress tracks the playable library. */
export async function profileStats(userId: string, currentRating: number) {
  const [row] = await prisma.$queryRaw<Career[]>(profileStatsQuery(userId));
  return profileStatsFromRow(row, currentRating);
}
