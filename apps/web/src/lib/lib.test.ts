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
