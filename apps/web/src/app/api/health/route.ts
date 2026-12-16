import { prisma } from "@codeza/db";

export const dynamic = "force-dynamic";

// Exercise the database and the problem seed. Keep traffic and errors private.
export async function GET() {
  let ok = false;
  try {
    const [problem] = await Promise.all([
      prisma.problem.findFirst({
        where: { source: "SEED", status: "ACCEPTED", testCases: { some: { isSample: false } } },
        select: { id: true },
      }),
      prisma.dailyChallenge.findFirst({ select: { day: true, _count: { select: { solves: true } } } }),
    ]);
    ok = problem !== null;
  } catch {
    // This route is public. Prisma logs query failures server-side.
  }
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
