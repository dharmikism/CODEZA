import assert from "node:assert/strict";
import { test } from "node:test";
import { GAME, TIER_LETTERS, tierRange } from "@codeza/shared";
import { LANDSCAPES, rankProgress } from "./rankBanner";

test("every rank has a distinct named landscape", () => {
  const banners = TIER_LETTERS.map((tier) => LANDSCAPES[tier]);
  assert.equal(new Set(banners.map(([name]) => name)).size, TIER_LETTERS.length);
  assert.equal(new Set(banners.map(([, path]) => path)).size, TIER_LETTERS.length);
});

test("the banner changes at each conservative rating threshold, including Z and A", () => {
  const rd = GAME.defaultRd;
  for (const [index, tier] of TIER_LETTERS.entries()) {
    const { max } = tierRange(index);
    if (max === null) continue;
    const before = rankProgress(max + 2 * rd - 0.1, rd);
    assert.equal(before.tier, tier);
    assert.equal(before.score, max - 1);
    assert.deepEqual(before.next, { tier: TIER_LETTERS[index + 1], points: 1 });
    assert.equal(rankProgress(max + 2 * rd, rd).tier, before.next.tier);
  }
  assert.deepEqual(rankProgress(GAME.defaultRating, rd), {
    tier: "Y", score: 800, progress: 0, next: { tier: "X", points: 75 },
  });
  assert.deepEqual(rankProgress(2700, 50), { tier: "A", score: 2600, progress: 1, next: null });
});
