import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNext } from "./safeNext";
import { clientIp, ipLimit, isLimited, rateLimit, recordHit } from "./rateLimit";

const ORIGIN = "http://localhost:3000";

test("safeNext keeps same-origin paths", () => {
  assert.equal(safeNext(null, ORIGIN), "/play");
  assert.equal(safeNext("/leaderboard", ORIGIN), "/leaderboard");
  assert.equal(safeNext("/match/abc?x=1#y", ORIGIN), "/match/abc?x=1#y");
  assert.equal(safeNext(`${ORIGIN}/profile/a`, ORIGIN), "/profile/a");
});

test("safeNext rejects anything that leaves the site", () => {
  for (const evil of ["//evil.com", "/\\evil.com", "\\\\evil.com", "https://evil.com/play", "javascript:alert(1)", "http://localhost:3001/"]) {
    assert.equal(safeNext(evil, ORIGIN), "/play", evil);
  }
});

test("rateLimit allows `limit` hits per window, then refuses with a retry time", () => {
  const key = `t:${Math.random()}`;
  for (let i = 0; i < 3; i++) assert.equal(rateLimit(key, 3, 60_000).ok, true);
  const r = rateLimit(key, 3, 60_000);
  assert.equal(r.ok, false);
  assert.ok(r.retryAfterSec > 0 && r.retryAfterSec <= 60);
});

test("isLimited does not count; recordHit does", () => {
  const key = `t:${Math.random()}`;
  for (let i = 0; i < 5; i++) assert.equal(isLimited(key, 2, 60_000).limited, false);
  recordHit(key);
  recordHit(key);
  assert.equal(isLimited(key, 2, 60_000).limited, true);
});

test("clientIp ignores X-Forwarded-For unless TRUST_PROXY=true, then takes the right-most hop", () => {
  const req = new Request(ORIGIN, { headers: { "x-forwarded-for": "6.6.6.6, 10.0.0.1" } });
  const before = process.env.TRUST_PROXY;
  try {
    delete process.env.TRUST_PROXY;
    assert.equal(clientIp(req), "direct");
    assert.equal(ipLimit(5, "direct"), 50);
    process.env.TRUST_PROXY = "true";
    assert.equal(clientIp(req), "10.0.0.1");
    assert.equal(ipLimit(5, "10.0.0.1"), 5);
  } finally {
    if (before === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = before;
  }
});

test("isAdmin matches listed usernames only, case-insensitively", async () => {
  const { isAdmin } = await import("./admin");
  assert.equal(isAdmin("Alice", " alice , bob"), true);
  assert.equal(isAdmin("bob", "alice,bob"), true);
  assert.equal(isAdmin("carol", "alice,bob"), false);
  assert.equal(isAdmin("alice", ""), false);
  assert.equal(isAdmin("alice", undefined), false);
  assert.equal(isAdmin("", "alice,,"), false);
  assert.equal(isAdmin(null, "alice"), false);
});

test("integrity: counts pastes, inserts, tab switches and time away", async () => {
  const { integrity } = await import("./integrity");
  const t0 = Date.UTC(2026, 0, 1);
  const at = (s: number) => new Date(t0 + s * 1000);
  const clean = integrity([{ type: "PASTE", data: { chars: 30 }, clientAt: at(5) }], t0 + 600_000);
  assert.equal(clean.flagged, false);
  assert.equal(clean.pastedChars, 30);

  const s = integrity(
    [
      { type: "TAB_HIDDEN", data: null, clientAt: at(10) },
      { type: "TAB_VISIBLE", data: null, clientAt: at(40) },
      { type: "PASTE", data: { chars: 250 }, clientAt: at(41) },
      { type: "TAB_HIDDEN", data: null, clientAt: at(100) },
      { type: "TAB_HIDDEN", data: null, clientAt: at(110) }, // duplicate hide: time counts from the first
      { type: "TAB_VISIBLE", data: null, clientAt: at(130) },
      { type: "TAB_HIDDEN", data: null, clientAt: at(590) }, // still hidden when the match ends at 600 s
    ],
    t0 + 600_000,
  );
  assert.equal(s.pastes, 1);
  assert.equal(s.pastedChars, 250);
  assert.equal(s.tabSwitches, 4);
  assert.equal(s.hiddenMs, (30 + 30 + 10) * 1000);
  assert.equal(s.flagged, true); // pasted more than 200 characters
});
