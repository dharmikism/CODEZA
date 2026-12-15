import { test } from "node:test";
import assert from "node:assert/strict";
import { findPairs, windowFor, type QueueEntry } from "./matchmaking";

const e = (userId: string, rating: number, joinedAt = 0): QueueEntry => ({ userId, username: userId, rating, rd: 100, volatility: 0.06, joinedAt });

test("window grows over time", () => {
  assert.equal(windowFor(0), 100);
  assert.equal(windowFor(5000), 150);
  assert.equal(windowFor(12000), 200);
});

test("close ratings pair immediately", () => {
  const pairs = findPairs([e("a", 1500), e("b", 1550)], 0);
  assert.equal(pairs.length, 1);
});

test("far ratings wait until windows widen", () => {
  assert.equal(findPairs([e("a", 1500), e("b", 1800)], 0).length, 0);
  assert.equal(findPairs([e("a", 1500), e("b", 1800)], 20000).length, 1);
});

test("closest candidate is chosen", () => {
  const pairs = findPairs([e("a", 1500, 0), e("b", 1590, 1), e("c", 1510, 2)], 10);
  assert.deepEqual(pairs.map(([x, y]) => [x.userId, y.userId]), [["a", "c"]]);
});
