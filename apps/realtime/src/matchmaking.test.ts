import { test } from "node:test";
import assert from "node:assert/strict";
import { Matchmaker, findPairs, windowFor, type QueueEntry } from "./matchmaking";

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

test("a cancelled search cannot start a later match from the same queue snapshot", async () => {
  const pairs: string[] = [];
  const mm = new Matchmaker(async (a, b) => {
    pairs.push(a.userId + b.userId);
    mm.leave("c");
    mm.join(e("c", 1500, Date.now()));
  }, () => {});
  for (const user of ["a", "b", "c", "d"]) mm.join(e(user, 1500));
  await (mm as unknown as { tick(): Promise<void> }).tick();
  assert.deepEqual(pairs, ["ab"]);
  assert.ok(mm.has("c") && mm.has("d"));
});

test("players being paired are not requeued, and leaving mid-pairing sticks if creation fails", async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const mm = new Matchmaker(
    async () => {
      await gate;
      throw new Error("db down");
    },
    () => {},
  );
  const now = Date.now();
  mm.join({ ...e("a", 1500), joinedAt: now });
  mm.join({ ...e("b", 1500), joinedAt: now });
  const ticking = (mm as unknown as { tick(): Promise<void> }).tick();
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(mm.isPairing("a") && mm.isPairing("b"), "both marked as pairing");
  assert.equal(mm.has("a"), false);
  mm.leave("a"); // a gives up while the match is being created
  release();
  await ticking;
  assert.equal(mm.has("a"), false, "a left: not requeued");
  assert.equal(mm.has("b"), true, "b requeued after the failure");
  assert.equal(mm.isPairing("a"), false);
});
