CREATE TABLE "DailyChallenge" (
    "day" TEXT NOT NULL,
    "problemId" TEXT NOT NULL,
    CONSTRAINT "DailyChallenge_pkey" PRIMARY KEY ("day"),
    CONSTRAINT "DailyChallenge_problemId_fkey" FOREIGN KEY ("problemId") REFERENCES "Problem"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "DailySolve" (
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "solvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DailySolve_pkey" PRIMARY KEY ("userId", "day"),
    CONSTRAINT "DailySolve_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "DailySolve_day_fkey" FOREIGN KEY ("day") REFERENCES "DailyChallenge"("day") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "DailySolve_day_idx" ON "DailySolve"("day");
