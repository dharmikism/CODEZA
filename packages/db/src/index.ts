import { PrismaClient } from "@prisma/client";

export * from "@prisma/client";

const globalForPrisma = globalThis as unknown as { __codezaPrisma?: PrismaClient };

/** Single PrismaClient per process (survives Next.js hot reloads in dev). */
export const prisma: PrismaClient =
  globalForPrisma.__codezaPrisma ?? new PrismaClient({ log: ["warn", "error"] });

if (process.env.NODE_ENV !== "production") globalForPrisma.__codezaPrisma = prisma;

/** Both web and realtime supply a server-derived London calendar date. The first
 * request pins that day's problem, even if more problems are seeded later. */
export async function dailyProblemId(day: string): Promise<string | null> {
  const existing = await prisma.dailyChallenge.findUnique({ where: { day } });
  if (existing) return existing.problemId;
  const pool = await prisma.problem.findMany({
    where: { source: "SEED", status: "ACCEPTED", testCases: { some: { isSample: false } } },
    select: { id: true },
    orderBy: { slug: "asc" },
  });
  if (!pool.length) return null;
  const problemId = pool[Math.floor(Date.parse(day) / 86_400_000) % pool.length].id;
  // Two servers can receive the first request together. Keep the winning insert.
  await prisma.dailyChallenge.createMany({ data: [{ day, problemId }], skipDuplicates: true });
  return (await prisma.dailyChallenge.findUniqueOrThrow({ where: { day } })).problemId;
}

export async function solvedDays(userId: string) {
  const rows = await prisma.dailySolve.findMany({ where: { userId }, select: { day: true } });
  return rows.map((row) => row.day);
}
