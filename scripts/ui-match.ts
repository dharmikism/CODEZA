/**
 * Browser end-to-end test: two separate browser contexts (like a normal and a private
 * window) sign up, queue, get matched and play a full match through the real UI.
 * Saves screenshots to SCREENSHOT_DIR (default ./screenshots).
 *
 *   npm run dev            (in another terminal)
 *   npm run e2e:ui
 */
import { config } from "dotenv";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync } from "node:fs";
config({ path: join(dirname(fileURLToPath(import.meta.url)), "../.env"), quiet: true } as never);

import { chromium, type Page } from "playwright";
import { prisma } from "@codeza/db";

const BASE = process.env.WEB_ORIGIN?.split(",")[0] ?? "http://localhost:3000";
const OUT = resolve(process.env.SCREENSHOT_DIR ?? "screenshots");
mkdirSync(OUT, { recursive: true });

const stamp = Date.now().toString(36).slice(-5);
const players = [
  { username: `ui_ada_${stamp}`, email: `ui_ada_${stamp}@bots.codeza.local`, password: "correct-horse-1" },
  { username: `ui_bo_${stamp}`, email: `ui_bo_${stamp}@bots.codeza.local`, password: "correct-horse-2" },
];

let step = 0;
async function shot(page: Page, name: string) {
  const file = join(OUT, `${String(++step).padStart(2, "0")}-${name}.png`);
  await page.screenshot({ path: file });
  console.log(`  📸 ${file}`);
}

function ok(msg: string) {
  console.log(`✓ ${msg}`);
}

async function cleanup() {
  const bots = await prisma.user.findMany({ where: { email: { endsWith: "@bots.codeza.local" } }, select: { id: true } });
  const ids = bots.map((b) => b.id);
  if (!ids.length) return;
  await prisma.match.deleteMany({ where: { players: { some: { userId: { in: ids } } } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

/** Replaces the Monaco model content the way a user edit would (fires onChange). */
async function setCode(page: Page, code: string) {
  await page.waitForFunction(() => (window as any).monaco?.editor?.getModels?.().length > 0, null, { timeout: 60_000 });
  await page.evaluate((c) => (window as any).monaco.editor.getModels()[0].setValue(c), code);
}

async function main() {
  const browser = await chromium.launch();
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  const [a, b] = await Promise.all([ctxA.newPage(), ctxB.newPage()]);
  for (const [p, n] of [[a, "A"], [b, "B"]] as const) {
    p.on("pageerror", (e) => console.log(`  [${n} page error] ${e.message}`));
  }

  try {
    await a.goto(BASE);
    await a.getByRole("link", { name: /Daily problem/ }).first().waitFor();
    if (await a.getByRole("link", { name: /Preview tier [A-Z] banner/ }).count() !== 26) throw new Error("rank gallery incomplete");
    await a.evaluate(() => document.fonts.ready);
    await shot(a, "landing");

    // Sign up both players through the form.
    for (const [page, pl] of [[a, players[0]], [b, players[1]]] as const) {
      await page.goto(`${BASE}/signup`);
      await page.fill('input[name="username"]', pl.username);
      await page.fill('input[name="email"]', pl.email);
      await page.fill('input[name="password"]', pl.password);
      await page.click('button:has-text("Sign up")');
      await page.waitForURL("**/play");
    }
    ok("both players signed up and landed on /play");
    await shot(a, "play-idle");

    // Queue
    await a.click('button:has-text("Find match")');
    await a.waitForSelector("text=Looking for an opponent");
    await shot(a, "play-searching");
    await b.click('button:has-text("Find match")');
    await Promise.all([a.waitForURL("**/match/**", { timeout: 30_000 }), b.waitForURL("**/match/**", { timeout: 30_000 })]);
    const matchId = a.url().split("/match/")[1];
    if (b.url().split("/match/")[1] !== matchId) throw new Error("players landed in different matches");
    ok(`matched into ${matchId}`);

    await a.waitForSelector("text=Examples", { timeout: 30_000 });
    await b.waitForSelector("text=Examples", { timeout: 30_000 });
    if (await a.getByText("Practice hint").count()) throw new Error("practice hint in a rated game");
    await a.waitForFunction(() => (window as any).monaco?.editor?.getModels?.().length > 0, null, { timeout: 60_000 });
    await shot(a, "match-start");

    const mp = await prisma.matchPlayer.findFirstOrThrow({ where: { matchId }, include: { problem: true } });
    const reference = mp.problem.referenceSolution!;
    ok(`problem: ${mp.problem.title}`);

    // B pastes a wrong solution and submits.
    await setCode(b, "print(0)\n");
    await b.click('button:has-text("Submit")');
    await b.waitForSelector("td:has-text('Wrong answer')", { timeout: 60_000 });
    await b.waitForSelector("text=failed on example 1", { timeout: 5_000 });
    ok("B sees Wrong answer");
    await shot(b, "b-wrong-answer");
    await a.waitForSelector("text=last: wrong answer", { timeout: 15_000 });
    ok("A sees B's wrong answer live");
    const spoken = (pg: typeof a) => pg.locator('[role="status"][aria-live="polite"]').innerText();
    const aSaid = await spoken(a);
    const bSaid = await spoken(b);
    if (!aSaid.includes("Your opponent submitted") || !aSaid.includes("Opponent's submission: Wrong answer")) throw new Error(`A's live region: ${aSaid}`);
    if (!bSaid.includes("Your submission: Wrong answer")) throw new Error(`B's live region: ${bSaid}`);
    ok("screen-reader live region announces both submissions");

    // B runs code that crashes on line 3: the editor marks that line, and the traceback's "line 3" jumps there.
    await setCode(b, "import sys\nn = len(sys.stdin.read())\nprint(n // 0)\n");
    await b.click('button:has-text("Run samples")');
    await b.waitForSelector('button[title="Go to line 3"]', { timeout: 60_000 });
    const markers = (await b.evaluate(
      `window.monaco.editor.getModelMarkers({ owner: "codeza" }).map(function (m) { return m.startLineNumber + ":" + m.message; })`,
    )) as string[];
    if (markers.length !== 1 || !markers[0].startsWith("3:ZeroDivisionError")) throw new Error(`editor markers: ${JSON.stringify(markers)}`);
    await b.evaluate(`window.monaco.editor.getEditors()[0].setPosition({ lineNumber: 1, column: 1 })`);
    await b.locator('button[title="Go to line 3"]').first().click();
    const cursorLine = await b.evaluate(`window.monaco.editor.getEditors()[0].getPosition().lineNumber`);
    if (cursorLine !== 3) throw new Error(`clicking "line 3" put the cursor on line ${cursorLine}`);
    ok("a runtime error is marked on its line in the editor, and the traceback links to it");
    await shot(b, "b-runtime-error");

    // Pasting from outside the editor is refused; copying and pasting your own code still works.
    const codeOf = (pg: typeof b) => pg.evaluate(() => (window as any).monaco.editor.getModels()[0].getValue() as string);
    const clipboard = (pg: typeof b, text: string) => pg.evaluate((t) => navigator.clipboard.writeText(t), text);
    await setCode(b, "x = 1\n");
    await b.click(".monaco-editor .view-lines");
    await b.keyboard.press("Control+End");
    await clipboard(b, "import os\nprint(os.listdir())\n");
    await b.keyboard.press("Control+V");
    await b.waitForSelector("text=Pasting from outside the editor is off", { timeout: 5_000 });
    if ((await codeOf(b)) !== "x = 1\n") throw new Error(`outside paste got in: ${JSON.stringify(await codeOf(b))}`);
    await b.keyboard.press("Control+A");
    await b.keyboard.press("Control+C");
    await b.keyboard.press("Control+End");
    await b.keyboard.press("Control+V");
    await b.waitForFunction(() => (window as any).monaco.editor.getModels()[0].getValue().split("x = 1").length === 3, null, { timeout: 5_000 });
    // A paste that bypasses the clipboard event (as the right-click menu does) is taken back out.
    const before = await codeOf(b);
    await b.evaluate(() => (window as any).monaco.editor.getEditors()[0].trigger("keyboard", "paste", { text: "print(42)\n" }));
    await b.waitForTimeout(300);
    if ((await codeOf(b)) !== before) throw new Error(`menu paste got in: ${JSON.stringify(await codeOf(b))}`);
    ok("outside pastes are refused with a notice; copying and pasting your own code works");
    await shot(b, "b-paste-blocked");

    // A types something to trigger "typing" for B, then runs samples with the reference.
    await a.click(".monaco-editor");
    await a.keyboard.type("# thinking");
    await b.waitForSelector("text=typing", { timeout: 10_000 });
    ok("B sees A typing");
    await setCode(a, reference);
    // Use the shortcut from inside the editor (Monaco must not swallow it).
    await a.click(".monaco-editor .view-lines");
    await a.keyboard.press("Control+Enter");
    await a.waitForSelector("text=Example 1:", { timeout: 60_000 });
    const sampleText = await a.locator("p", { hasText: /^Example \d+:/ }).allInnerTexts();
    if (!sampleText.every((t) => t.includes("Accepted"))) throw new Error(`sample run failed: ${sampleText.join(" | ")}`);
    ok("A's sample run passes");
    await shot(a, "a-sample-run");

    // Custom input: prefilled with example 1, so the output must match example 1's answer.
    const sample1 = await prisma.testCase.findFirstOrThrow({ where: { problemId: mp.problemId, isSample: true }, orderBy: { ordinal: "asc" } });
    await a.waitForTimeout(2200); // run cooldown
    await a.click('button:has-text("Custom input")');
    await a.click('button:has-text("Run with this input")');
    await a.waitForSelector("text=Finished", { timeout: 60_000 });
    const out = await a.locator("pre").filter({ hasText: sample1.expected.trim().split("\n")[0] }).count();
    if (out === 0) throw new Error("custom input output does not match example 1");
    ok("custom input run shows the program's output");
    await shot(a, "a-custom-input");

    // A simulates a tab switch (logged) and submits.
    // Passed as a string: tsx would otherwise inject helpers the browser does not have.
    await a.evaluate(`
      Object.defineProperty(document, "hidden", { configurable: true, get: function () { return true; } });
      document.dispatchEvent(new Event("visibilitychange"));
      Object.defineProperty(document, "hidden", { configurable: true, get: function () { return false; } });
      document.dispatchEvent(new Event("visibilitychange"));
    `);
    await a.click('button:has-text("Submit")');
    await a.waitForSelector("text=Victory", { timeout: 60_000 });
    await b.waitForSelector("text=Defeat", { timeout: 15_000 });
    ok("A sees Victory, B sees Defeat");
    await shot(a, "a-victory");
    await shot(b, "b-defeat");
    await b.getByRole("dialog", { name: "Defeat" }).waitFor();
    if (!(await b.evaluate(`!!document.activeElement?.closest('[role="dialog"]')`))) throw new Error("focus is not in the result dialog");
    await b.keyboard.press("Escape");
    await b.getByRole("dialog").waitFor({ state: "detached", timeout: 5_000 });
    ok("result dialog takes focus and closes with Escape");

    // Rematch: B reopens the result and asks; A accepts; both land in a new match.
    await b.click('button:has-text("Match over · see result")');
    await b.click('button:has-text("Rematch")');
    await b.waitForSelector("text=Waiting for", { timeout: 10_000 });
    await a.waitForSelector("text=wants a rematch", { timeout: 10_000 });
    await shot(a, "a-rematch-offer");
    await a.click('[role="dialog"] button:has-text("Accept")');
    const inNewMatch = (pg: typeof a) => pg.waitForURL((u) => u.pathname.startsWith("/match/") && !u.pathname.endsWith(matchId), { timeout: 20_000 });
    await Promise.all([inNewMatch(a), inNewMatch(b)]);
    const rematchId = a.url().split("/match/")[1];
    if (b.url().split("/match/")[1] !== rematchId) throw new Error("players landed in different rematches");
    await a.waitForSelector('button:has-text("forfeit")', { timeout: 20_000 });
    ok("rematch: offer, accept, both players moved to the new match");
    b.once("dialog", (d) => d.accept());
    await b.click('button:has-text("forfeit")');
    await a.waitForSelector("text=Victory", { timeout: 20_000 });
    ok("rematch plays out like any match");
    // Back to the first match for the remaining checks.
    await a.goto(`${BASE}/match/${matchId}`);
    await a.waitForSelector("text=Victory", { timeout: 20_000 });

    // Summary, profile, leaderboard
    await a.click('a:has-text("Match summary")');
    await a.waitForSelector("text=Integrity log");
    await shot(a, "summary");
    await a.goto(`${BASE}/profile/${players[0].username}`);
    await a.waitForSelector("text=Recent matches");
    await shot(a, "profile");
    const banner = a.locator("main [data-banner]");
    const profileTier = await banner.getAttribute("data-banner");
    if (!profileTier || !/^[A-Z]$/.test(profileTier)) throw new Error("missing profile rank banner");
    await banner.getByRole("link", { name: new RegExp(`^Tier ${profileTier}`) }).click();
    const preview = a.getByRole("combobox", { name: "Preview tier" });
    if (await preview.inputValue() !== profileTier) throw new Error("banner preview opened on a different tier");
    await preview.selectOption("Z");
    await a.locator('#banners [data-banner="Z"]').waitFor();
    await a.getByRole("button", { name: "Higher tier" }).click();
    await a.locator('#banners [data-banner="Y"]').waitFor();
    if (new URL(a.url()).searchParams.get("tier") !== "Y") throw new Error("tier preview URL is stale");
    await a.getByRole("link", { name: "View tier Y players" }).click();
    await a.waitForURL("**/leaderboard?tier=Y");
    const tierFilter = a.getByRole("combobox", { name: "Filter by tier" });
    if (await tierFilter.inputValue() !== "Y") throw new Error("preview opened the wrong leaderboard tier");
    await tierFilter.selectOption(profileTier);
    await a.getByRole("button", { name: "Search" }).click();
    await a.locator("tbody").getByText(players[0].username, { exact: true }).waitFor();
    ok("profile opens its rank banner and the preview changes tiers");
    await a.goto(`${BASE}/leaderboard`);
    await a.waitForSelector(`text=${players[0].username}`);
    await shot(a, "leaderboard");
    ok("summary, profile and leaderboard render");

    const search = a.getByRole("searchbox", { name: "Search players by username" });
    await search.fill(players[1].username.toUpperCase());
    await search.press("Enter");
    await a.waitForURL((url) => url.searchParams.get("q") === players[1].username.toUpperCase());
    const results = a.locator("tbody tr");
    await results.getByText(players[1].username, { exact: true }).waitFor();
    if (await results.count() !== 1) throw new Error("leaderboard did not filter to the opponent");
    await search.fill("no-such-player");
    await a.getByRole("button", { name: "Search" }).click();
    await a.getByText(/No ranked players found/).waitFor();
    await a.getByRole("link", { name: "Clear search" }).click();
    await a.waitForURL((url) => url.pathname === "/leaderboard" && !url.search);
    if (await search.inputValue()) throw new Error("clearing the leaderboard left the query in the field");
    ok("leaderboard search, empty results and clearing");

    // Open-redirect guard: a backslash path must not leave the site after login.
    await b.goto(`${BASE}/login?next=${encodeURIComponent("/\\example.com")}`);
    await b.fill('input[name="login"]', players[1].username);
    await b.fill('input[name="password"]', players[1].password);
    await b.click('button:has-text("Log in")');
    await b.waitForURL("**/play", { timeout: 15_000 });
    if (!b.url().startsWith(BASE)) throw new Error(`left the site: ${b.url()}`);
    ok("login ignores an off-site ?next= redirect");

    // Challenge link: A creates one on /play, B opens it and accepts.
    await a.goto(`${BASE}/play`);
    await a.click('button:has-text("Challenge a friend")');
    const link = await a.inputValue('input[aria-label="Challenge link"]');
    if (!/\/challenge\/[2-9A-Z]{8}$/.test(link)) throw new Error(`challenge link: ${link}`);
    await shot(a, "challenge-link");
    // Someone logged out is sent to log in, and "Create an account" keeps the link as the destination.
    const ctxC = await browser.newContext();
    const c = await ctxC.newPage();
    await c.goto(link);
    await c.waitForURL("**/login?next=**");
    const signupHref = await c.getAttribute('a:has-text("Create an account")', "href");
    await ctxC.close();
    if (!signupHref?.includes(encodeURIComponent(new URL(link).pathname))) throw new Error(`signup link drops ?next=: ${signupHref}`);
    ok("a logged-out friend is sent to log in, and signing up keeps the challenge");
    await b.goto(link);
    await b.waitForSelector(`text=${players[0].username} challenges you`);
    await shot(b, "challenge-accept");
    await b.click('button:has-text("Accept")');
    await Promise.all([a.waitForURL("**/match/**", { timeout: 30_000 }), b.waitForURL("**/match/**", { timeout: 30_000 })]);
    if (a.url() !== b.url() || a.url().endsWith(matchId)) throw new Error(`challenge: ${a.url()} vs ${b.url()}`);
    ok("challenge: link, accept, both players in a new match");
    await a.waitForSelector("text=Examples", { timeout: 30_000 });
    b.once("dialog", (d) => d.accept());
    await b.waitForSelector('button:has-text("forfeit")', { timeout: 30_000 });
    await b.click('button:has-text("forfeit")');
    await a.waitForSelector("text=Victory", { timeout: 20_000 });

    const events = await prisma.antiCheatEvent.groupBy({ by: ["type"], where: { matchId }, _count: true });
    console.log("  anti-cheat events:", events.map((e) => `${e.type}×${e._count}`).join(", ") || "none");
    const count = (t: string) => events.find((e) => e.type === t)?._count ?? 0;
    // Exactly one large insert: the scripted code drop in A. Re-renders must never rewrite the editor.
    if (count("LARGE_INSERT") !== 1 || count("TAB_HIDDEN") !== 1) throw new Error("unexpected anti-cheat event counts");
    ok("anti-cheat log matches what happened");

    console.log("\nUI end-to-end match passed.");
  } catch (err) {
    await shot(a, "failure-A").catch(() => {});
    await shot(b, "failure-B").catch(() => {});
    throw err;
  } finally {
    await browser.close();
    if (!process.env.KEEP_BOTS) await cleanup();
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
