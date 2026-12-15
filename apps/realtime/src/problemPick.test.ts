import { test } from "node:test";
import assert from "node:assert/strict";
import { pickFreshest } from "./problemPick";

const pool = ["a", "b", "c"].map((id) => ({ id }));

test("pickFreshest: an unseen problem wins", () => {
  for (let i = 0; i < 20; i++) assert.equal(pickFreshest(pool, ["a", "b", "a"]).id, "c");
});

test("pickFreshest: when all were seen, the one seen longest ago wins (never the last one)", () => {
  // Most recent first: b was just played, then c, then a long ago.
  for (let i = 0; i < 20; i++) assert.equal(pickFreshest(pool, ["b", "c", "b", "a"]).id, "a");
});

test("pickFreshest: random among equally fresh problems", () => {
  const seen = new Set<string>();
  let x = 0;
  const rnd = () => ((x = (x + 0.37) % 1), x);
  for (let i = 0; i < 20; i++) seen.add(pickFreshest(pool, [], rnd).id);
  assert.deepEqual([...seen].sort(), ["a", "b", "c"]);
});
