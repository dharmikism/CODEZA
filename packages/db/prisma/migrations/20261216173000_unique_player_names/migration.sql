-- Login, profile lookup, leaderboard search and moderation all ignore case.
-- Enforce that rule even if two signups race through the availability check.
CREATE UNIQUE INDEX "User_username_lower_key" ON "User" (lower("username"));
