/** Run against the integrated app with a throwaway account. */
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { londonDay, shiftDay, type SubmissionDTO } from "@codeza/shared";
import { call, check, connect, prisma, sleep } from "./lib";

const origin = process.env.WEB_ORIGIN?.split(",")[0] ?? "http://localhost:3000";
const out = resolve(process.env.SCREENSHOT_DIR ?? "screenshots");
mkdirSync(out, { recursive: true });

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const username = "daily_" + Date.now().toString(36);
  const email = username + "@bots.codeza.local";
  const day = londonDay();
  const outside = new Set<string>();
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith("http") && url.origin !== origin) outside.add(url.origin);
  });
  page.on("pageerror", (e) => console.log("Page error", e.message));
  try {
    // Cut the connection during the first submit. Subsequent attempts use
    // the real judge, including both a wrong answer and an acceptance.
    let interrupt = true;
    await page.routeWebSocket(/\/socket\.io\//, (client) => {
      const server = client.connectToServer();
      client.onMessage(async (message) => {
        if (interrupt && typeof message === "string" && message.includes('"daily:submit"')) {
          interrupt = false;
          await Promise.all([client.close(), server.close()]);
        } else {
          server.send(message);
        }
      });
    });
    await page.goto(origin + "/daily");
    const daily = await prisma.dailyChallenge.findUniqueOrThrow({ where: { day }, include: { problem: true } });
    await page.getByRole("heading", { name: daily.problem.title }).waitFor();
    check(!(await page.content()).includes("referenceSolution"), "public daily page only exposes the prompt and examples");
    const hint = page.locator("details").filter({ hasText: "Practice hint" });
    check(!await hint.locator("p").isVisible(), "practice hints start collapsed");
    await hint.locator("summary").click();
    await hint.locator("p").waitFor();
    await page.getByRole("link", { name: "Sign up free" }).click();
    await page.fill('input[name="username"]', username);
    await page.fill('input[name="email"]', email);
    await page.fill('input[name="password"]', "test-account-123");
    await page.getByRole("button", { name: "Sign up" }).click();
    await page.waitForURL(origin + "/daily");
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const model = async () => {
      await page.waitForFunction(() => (window as any).monaco?.editor.getModels().length > 0);
      return page.evaluate(() => (window as any).monaco.editor.getModels()[0].getValue());
    };
    await model();
    const setCode = (code: string) => page.evaluate((s) => (window as any).monaco.editor.getModels()[0].setValue(s), code);
    await setCode("print('wrong answer')");
    const submit = page.getByRole("button", { name: "Submit", exact: true });
    await submit.click();
    await page.getByRole("alert").filter({ hasText: "No result received" }).waitFor({ timeout: 10_000 });
    await submit.click({ timeout: 15_000 });
    await page.locator('td:has-text("Wrong answer")').waitFor({ timeout: 60_000 });
    check(await model() === "print('wrong answer')", "a lost reply releases the editor and keeps the draft for retry");
    check(await prisma.dailySolve.count({ where: { userId: user.id } }) === 0, "wrong answers earn no credit");

    // Wake this document after even a 25-hour UK day. Reload restores the clock.
    await page.evaluate(() => {
      const tomorrow = Date.now() + 26 * 3_600_000;
      Date.now = () => tomorrow;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.getByRole("link", { name: /Open new problem/ }).waitFor();
    check(await submit.isDisabled() && await page.getByRole("button", { name: "Run samples" }).isDisabled(),
      "the previous day's editor closes to new runs and submissions");
    await page.getByRole("button", { name: "Custom input" }).click();
    check(await page.getByRole("button", { name: "Run with this input" }).isDisabled(), "custom runs close at midnight too");
    await page.reload();
    check(await model() === "print('wrong answer')", "the draft survives a reload");
    const code = daily.problem.referenceSolution!;
    await setCode(code);
    await page.getByRole("button", { name: "Run samples" }).click();
    await page.getByText("Accepted", { exact: true }).first().waitFor({ timeout: 60_000 });
    check(await prisma.dailySolve.count({ where: { userId: user.id } }) === 0, "samples award no solve");
    await sleep(3000);
    await submit.click();
    await page.getByText("Solved today", { exact: false }).waitFor({ timeout: 90_000 });
    await page.getByText("1-day streak").waitFor();
    await page.screenshot({ path: resolve(out, "daily-solved.png") });

    const socket = await connect(process.env.NEXT_PUBLIC_REALTIME_URL ?? "http://localhost:4000", user);
    try {
      const send = (date: string) => call<SubmissionDTO>((ack) => socket.emit("daily:submit", { day: date, code }, ack));
      const stale = await send(shiftDay(day, -1)).catch((e: Error) => e.message);
      check(typeof stale === "string" && stale.includes("changed"), "the realtime server rejects yesterday's problem");
      await sleep(3000);
      check((await send(day)).verdict === "ACCEPTED", "a repeat acceptance is safe");
    } finally {
      socket.close();
    }
    const after = await prisma.user.findUniqueOrThrow({ where: { email }, include: { dailySolves: true, matchPlayers: true } });
    check(after.dailySolves.length === 1 && after.dailySolves[0].day === day, "one daily credit across sessions");
    check(after.rating === user.rating && after.rd === user.rd && !after.matchPlayers.length, "practice keeps match history and rating untouched");
    check(outside.size === 0, "editor and fonts load locally");
    await page.reload();
    await page.getByText("Solved today", { exact: false }).waitFor();
    await page.setViewportSize({ width: 320, height: 730 });
    await page.getByRole("button", { name: /^code$/i }).click();
    await model();
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "mobile daily editor fits");
    await page.screenshot({ path: resolve(out, "daily-phone.png") });
    await page.goto(origin + "/profile/" + username);
    await page.locator(`li[title="${day} solved"]`).waitFor();
    await page.goto(origin + "/play");
    await page.getByRole("link", { name: /Daily problem.*Solved/ }).waitFor();
    check(true, "daily completion appears on the profile and play pages");
  } catch (e) {
    await page.screenshot({ path: resolve(out, "daily-failure.png") }).catch(() => {});
    throw e;
  } finally {
    await browser.close();
    await prisma.user.deleteMany({ where: { email, username } });
    await prisma.$disconnect();
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
