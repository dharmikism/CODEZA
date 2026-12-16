/** Exercise public profiles against an isolated, seeded test database and the matching web app. */
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";
import type { Prisma } from "@codeza/db";
import { londonDay, shiftDay } from "@codeza/shared";
import { check, prisma } from "./lib";

const origin = process.env.WEB_ORIGIN?.split(",")[0] ?? "http://localhost:3000";
const out = resolve(process.env.SCREENSHOT_DIR ?? "screenshots");

// Rating after the match, seconds to first acceptance, problem index.
// The twelve solves average 5:00. One is a lost tiebreak, one repeats the first
// problem, and the win by forfeit earned no solve.
const results: [number, number | null, number][] = [
  [1602, 270, 0], [1554, null, 13], [1610, 96, 1], [1572, null, 14],
  [1657, 180, 2], [1681, 420, 3], [1700, 395, 4], [1748, 205, 5],
  [1791, 330, 6], [1822, 504, 7], [1841, null, 15], [1770, null, 16],
  [1718, 378, 8], [1756, 222, 9], [1794, 341, 10], [1826, 259, 0],
];

async function seedProfiles() {
  const now = Date.now();
  const dayMs = 86_400_000;
  const problems = await prisma.problem.findMany({
    where: { source: "SEED", status: "ACCEPTED" }, orderBy: { slug: "asc" }, select: { id: true },
  });
  if (problems.length < 17) throw new Error("Seed the test problem library first");
  const suffix = randomBytes(3).toString("hex");
  const account = (name: string) => ({
    id: randomUUID(), username: name + "_" + suffix, email: name + suffix + "@profile.invalid",
    passwordHash: "!", createdAt: new Date(now - 60 * dayMs),
  });
  const player = account("ember");
  const rookie = account("ripple");
  const rivals = ["orbit", "luna", "kai"].map(account);
  const games = results.map(([ratingAfter, seconds, index], i) => {
    const ratingBefore = results[i - 1]?.[0] ?? 1500;
    const won = ratingAfter > ratingBefore;
    const rival = rivals[i % rivals.length];
    const start = now - (results.length - i - 1) * dayMs - 3_600_000;
    const solve = new Date(start + (seconds ?? 300) * 1000);
    const matchId = randomUUID();
    const common = { matchId, problemId: problems[index].id, rdBefore: 110, rdAfter: 100, volBefore: 0.06 };
    return {
      match: {
        id: matchId, status: "FINISHED", startedAt: new Date(start), endsAt: new Date(start + 900_000),
        finishedAt: new Date(solve.getTime() + 3000), winnerId: won ? player.id : rival.id,
        endReason: won && seconds === null ? "FORFEIT" : !won && seconds !== null ? "TIEBREAK_RUNTIME" : "SOLVED",
      } satisfies Prisma.MatchCreateManyInput,
      players: [
        { ...common, userId: player.id, result: won ? "WIN" : "LOSS",
          ratingBefore, ratingAfter, solvedAt: seconds === null ? null : solve },
        { ...common, userId: rival.id, result: won ? "LOSS" : "WIN",
          ratingBefore: 1500, ratingAfter: won ? 1480 : 1520, solvedAt: won ? null : solve },
      ] satisfies Prisma.MatchPlayerCreateManyInput[],
    };
  });
  const today = londonDay(now);
  const days = [25, 24, 21, 20, 19, 18, 17, 16, 12, 11, 7, 4, 3, 2, 1].map((n) => shiftDay(today, -n));
  return prisma.$transaction(async (tx) => {
    await tx.user.createMany({ data: [
      { ...player, rating: 1826, rd: 100, wins: 12, losses: 4, lastRatedAt: games.at(-1)!.match.finishedAt },
      rookie, ...rivals,
    ] });
    await tx.match.createMany({ data: games.map((g) => g.match) });
    await tx.matchPlayer.createMany({ data: games.flatMap((g) => g.players) });
    // Reuse any pinned days without modifying them. Track only rows we inserted.
    const created = await tx.dailyChallenge.createManyAndReturn({
      data: days.map((day, i) => ({ day, problemId: problems[i % 13].id })), skipDuplicates: true,
    });
    const pinned = await tx.dailyChallenge.findMany({ where: { day: { in: days } } });
    await tx.dailySolve.createMany({
      data: days.map((day) => ({ day, userId: player.id, solvedAt: new Date(day + "T12:00:00Z") })),
    });
    const unique = new Set([...problems.slice(0, 11).map((p) => p.id), ...pinned.map((p) => p.problemId)]);
    return {
      player, rookie, unique: unique.size,
      clean: () => prisma.$transaction(async (cleanup) => {
        await cleanup.match.deleteMany({ where: { id: { in: games.map((g) => g.match.id) } } });
        await cleanup.user.deleteMany({ where: { id: { in: [player, rookie, ...rivals].map((u) => u.id) } } });
        if (created.length) await cleanup.dailyChallenge.deleteMany({ where: { OR: created, solves: { none: {} } } });
      }),
    };
  });
}

async function main() {
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const shot = (name: string) => page.screenshot({ path: resolve(out, "profile-" + name + ".png"), fullPage: true });
  async function open(user: { username: string; email: string }) {
    const res = await page.goto(origin + "/profile/" + user.username);
    check(res?.ok(), "public profile loads for " + user.username);
    await page.getByRole("heading", { name: user.username, exact: true }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    check(!(await page.content()).includes(user.email), "private account email stays off the public page");
  }
  async function stat(key: string, expected: string) {
    const value = (await page.locator(`[data-stat="${key}"]`).innerText()).trim().replace(/,/g, "");
    check(value === expected, `${key} expected ${expected}, got ${value}`);
  }
  let fixture: Awaited<ReturnType<typeof seedProfiles>> | undefined;
  try {
    fixture = await seedProfiles();
    await open(fixture.rookie);
    await stat("unique-solved", "0");
    await stat("daily-streak", "0");
    await shot("empty");

    await open(fixture.player);
    await stat("unique-solved", String(fixture.unique));
    await stat("avg-solve", "5:00");
    await stat("fastest-solve", "1:36");
    await stat("daily-streak", "4");
    await stat("win-streak", "3");
    await stat("peak-rating", "1841");
    const chart = page.getByRole("slider", { name: "Rating history" });
    check(await chart.getAttribute("aria-valuemax") === "16", "rating chart includes all 16 matches");
    await shot("desktop");
    await page.getByRole("button", { name: "Last 10 matches" }).click();
    check(await chart.getAttribute("aria-valuemax") === "10", "chart switches to the latest ten matches");
    await chart.press("End");
    await chart.press("ArrowLeft");
    check(await chart.getAttribute("aria-valuenow") === "9", "keyboard navigation inspects the preceding result");
    await page.getByRole("button", { name: "Last 16 matches" }).click();

    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await shot(width === 390 ? "phone" : "narrow");
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "profile fits at " + width + "px");
    }
    check(!errors.length, "no browser exceptions " + errors.join(", "));
  } catch (e) {
    await shot("failure").catch(() => {});
    throw e;
  } finally {
    await browser.close().catch(() => {});
    await fixture?.clean();
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
