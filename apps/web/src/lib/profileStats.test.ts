import assert from "node:assert/strict";
import { test } from "node:test";
import { Prisma, prisma } from "@codeza/db";
import { profileStatsFromRow, profileStatsQuery } from "./profileStats";

const empty = {
  uniqueSolved: 0, ratedSolved: 0, averageSolveMs: null, fastestSolveMs: null,
  peakRating: null, winStreak: 0, bestWinStreak: 0, byDifficulty: null,
};

test("a new player has a rating and no invented solve times", () => {
  const stats = profileStatsFromRow(empty, 1500);
  assert.equal(stats.peakRating, 1500);
  assert.equal(stats.averageSolveMs, null);
  assert.equal(stats.fastestSolveMs, null);
  assert.deepEqual(stats.byDifficulty.map((level) => level.difficulty), [1, 2, 3, 4, 5]);
  assert.ok(stats.byDifficulty.every((level) => level.total === 0 && level.solved === 0));
});

test("the highest rating includes the current rating and retains fractional points", () => {
  const row = { ...empty, peakRating: 1600.25 };
  assert.equal(profileStatsFromRow(row, 1200).peakRating, 1600.25);
  assert.equal(profileStatsFromRow(row, 1700.5).peakRating, 1700.5);
});

// These named CTEs shadow every table used by the real query. No schema, seed
// data or writes are needed, even when the CI database is still empty.
const fixtures = Prisma.sql`
  WITH games(id, player, problem, result, before, after, seconds, status) AS (
    VALUES
      (1, 'ada', 1, 'WIN',  1500, 1600,   10, 'FINISHED'),
      (2, 'ada', 1, 'WIN',  1600, 1700,   20, 'FINISHED'),
      (3, 'ada', 2, 'WIN',  1700, 1800, NULL, 'FINISHED'),
      (4, 'ada', 2, 'DRAW', 1800, 1780, NULL, 'FINISHED'),
      (5, 'ada', 2, 'WIN',  1780, 1790,    3, 'FINISHED'),
      (6, 'ada', 1, 'LOSS', 1790, 1700,   30, 'FINISHED'),
      (7, 'ada', 3, 'WIN',  1700, 1720, NULL, 'FINISHED'),
      (8, 'ada', 3, 'WIN',  1720, 1750,    7, 'FINISHED'),
      (9, 'ada', 5, 'LOSS', 1750, 1900,    1, 'ABORTED'),
      (10,'ada', 5, NULL,   1750, NULL, NULL, 'ACTIVE'),
      (11,'bob', 5, 'LOSS', 1500, 1300, NULL, 'FINISHED')
  ),
  "Match" AS (
    SELECT id, status, TIMESTAMP '2026-05-01' AS "startedAt",
           TIMESTAMP '2026-05-01' + id * INTERVAL '1 minute' AS "finishedAt"
    FROM games
  ),
  "MatchPlayer" AS (
    SELECT id AS "matchId", player AS "userId", problem AS "problemId", result,
           before AS "ratingBefore", after AS "ratingAfter",
           TIMESTAMP '2026-05-01' + seconds * INTERVAL '1 second' AS "solvedAt"
    FROM games
  ),
  "DailyChallenge"(day, "problemId") AS (VALUES (1, 1), (2, 4), (3, 4), (4, 5)),
  "DailySolve"(day, "userId") AS (VALUES (1, 'ada'), (2, 'ada'), (3, 'ada'), (4, 'bob')),
  "Problem"(id, difficulty, status) AS (
    VALUES (1, 1, 'ACCEPTED'), (2, 1, 'ACCEPTED'), (3, 3, 'ACCEPTED'), (4, 4, 'ACCEPTED'),
           (5, 4, 'ACCEPTED'), (6, 5, 'DRAFT'), (7, 5, 'ACCEPTED')
  ),
  "TestCase"("problemId", "isSample") AS (
    VALUES (1, FALSE), (1, FALSE), (2, FALSE), (3, FALSE), (4, FALSE), (5, FALSE), (6, FALSE), (7, TRUE)
  )
`;

async function fromFixture(player: string, rating: number) {
  type Row = Parameters<typeof profileStatsFromRow>[0];
  const [row] = await prisma.$queryRaw<Row[]>`${fixtures} SELECT * FROM (${profileStatsQuery(player)}) stats`;
  return profileStatsFromRow(row, rating);
}

const needsDatabase = { skip: !process.env.DATABASE_URL && "Set DATABASE_URL for the PostgreSQL fixture" };

test("solves count accepted matches, include tiebreak losses and deduplicate the daily library", needsDatabase, async () => {
  const stats = await fromFixture("ada", 1750);
  assert.equal(stats.uniqueSolved, 4);
  assert.equal(stats.ratedSolved, 5);
  assert.equal(stats.averageSolveMs, 14_000);
  assert.equal(stats.fastestSolveMs, 3_000);
  assert.equal(stats.peakRating, 1800);
  assert.equal(stats.winStreak, 2);
  assert.equal(stats.bestWinStreak, 3);
  assert.deepEqual(stats.byDifficulty.map(({ solved, total }) => [solved, total]),
    [[2, 2], [0, 0], [1, 1], [1, 2], [0, 0]]);
});

test("a daily solve counts without a match time and a first loss preserves the starting peak", needsDatabase, async () => {
  const stats = await fromFixture("bob", 1300);
  assert.equal(stats.uniqueSolved, 1);
  assert.equal(stats.ratedSolved, 0);
  assert.equal(stats.averageSolveMs, null);
  assert.equal(stats.fastestSolveMs, null);
  assert.equal(stats.peakRating, 1500);
  assert.equal(stats.winStreak, 0);
  assert.equal(stats.bestWinStreak, 0);
});
