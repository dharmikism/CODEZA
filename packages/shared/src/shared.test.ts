import { test } from "node:test";
import assert from "node:assert/strict";
import { glicko2Update, tierOf, tierIndex, decideBetweenAccepted, TIER_LETTERS, inflateRd, effectiveRd, RATING_PERIOD_MS, tierRange } from "./index";

test("tiers: Z to A boundaries", () => {
  assert.equal(TIER_LETTERS.length, 26);
  assert.equal(tierOf(1500, 350), "Y"); // new player: 800 conservative
  assert.equal(tierOf(700, 50), "Z");
  assert.equal(tierOf(2700, 30), "A");
  assert.equal(tierOf(2659, 30), "B"); // 2599
  assert.equal(tierIndex(1000, 100), 1); // 800 → Y
});

test("glicko2: winner gains, loser drops, RD shrinks", () => {
  const a = { rating: 1500, rd: 350, volatility: 0.06 };
  const b = { rating: 1500, rd: 350, volatility: 0.06 };
  const a2 = glicko2Update(a, b, 1);
  const b2 = glicko2Update(b, a, 0);
  assert.ok(a2.rating > 1500 && b2.rating < 1500);
  assert.ok(Math.abs(a2.rating - 1500 - (1500 - b2.rating)) < 1e-6);
  assert.ok(a2.rd < 350 && b2.rd < 350);
});

test("glicko2: matches Glickman's paper example (single game)", () => {
  // Player 1500/200 beats 1400/30 → expected rating increase ~ +63 (one game slice of the paper's example).
  const r = glicko2Update({ rating: 1500, rd: 200, volatility: 0.06 }, { rating: 1400, rd: 30, volatility: 0.06 }, 1);
  assert.ok(r.rating > 1550 && r.rating < 1580, String(r.rating));
});

test("winner: earlier submission wins outside the tie window", () => {
  const d = decideBetweenAccepted(
    { userId: "a", submittedAt: 10_000, largeRuntimeMs: 900 },
    { userId: "b", submittedAt: 15_000, largeRuntimeMs: 100 },
  );
  assert.deepEqual(d, { winnerId: "a", reason: "SOLVED" });
});

test("winner: runtime breaks ties inside the window", () => {
  const d = decideBetweenAccepted(
    { userId: "a", submittedAt: 10_000, largeRuntimeMs: 900 },
    { userId: "b", submittedAt: 11_000, largeRuntimeMs: 100 },
  );
  assert.deepEqual(d, { winnerId: "b", reason: "TIEBREAK_RUNTIME" });
});

test("winner: same runtime inside window falls back to submit order", () => {
  const d = decideBetweenAccepted(
    { userId: "a", submittedAt: 10_500, largeRuntimeMs: 100 },
    { userId: "b", submittedAt: 10_000, largeRuntimeMs: 102 },
  );
  assert.deepEqual(d, { winnerId: "b", reason: "SOLVED" });
});

test("glicko2: RD grows with inactivity, capped at 350", () => {
  assert.equal(inflateRd(50, 0.06, 0), 50);
  const month = inflateRd(50, 0.06, 30);
  assert.ok(month > 70 && month < 80, String(month));
  assert.equal(inflateRd(300, 0.06, 10_000), 350);
  const now = Date.now();
  assert.equal(effectiveRd({ rd: 80, volatility: 0.06, lastRatedAt: null }, now), 80);
  assert.ok(effectiveRd({ rd: 80, volatility: 0.06, lastRatedAt: new Date(now - 7 * RATING_PERIOD_MS) }, now) > 80);
});

test("tiers: ranges tile the ladder and agree with tierIndex", () => {
  assert.deepEqual(tierRange(0), { min: null, max: 800 });
  assert.deepEqual(tierRange(TIER_LETTERS.length - 1), { min: 2600, max: null });
  for (let i = 1; i < TIER_LETTERS.length - 1; i++) {
    const { min, max } = tierRange(i);
    assert.equal(min, tierRange(i - 1).max);
    assert.equal(tierIndex(min! + 0, 0), i);
    assert.equal(tierIndex(max! - 0.01, 0), i);
  }
});
