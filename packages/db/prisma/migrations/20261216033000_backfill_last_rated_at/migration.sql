-- Players rated before "lastRatedAt" existed: take the end of their latest rated match,
-- so inactivity starts counting from there instead of never.
UPDATE "User" AS u
SET "lastRatedAt" = sub.last_finished
FROM (
  SELECT mp."userId", MAX(m."finishedAt") AS last_finished
  FROM "MatchPlayer" mp
  JOIN "Match" m ON m."id" = mp."matchId"
  WHERE mp."ratingAfter" IS NOT NULL AND m."finishedAt" IS NOT NULL
  GROUP BY mp."userId"
) AS sub
WHERE u."id" = sub."userId" AND u."lastRatedAt" IS NULL;
