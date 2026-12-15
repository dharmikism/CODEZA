import { test } from "node:test";
import assert from "node:assert/strict";
import type { ChallengeDTO } from "@codeza/shared";
import { ChallengeBook, newChallengeCode } from "./challenge";

function book(ttl = 60_000) {
  let t = 1_000;
  const sent: [string, ChallengeDTO][] = [];
  let n = 0;
  const b = new ChallengeBook((u, s) => sent.push([u, s]), ttl, () => t, () => `CODE${++n}`);
  return { b, sent, advance: (ms: number) => (t += ms) };
}

test("codes are 8 unambiguous characters", () => {
  for (let i = 0; i < 50; i++) assert.match(newChallengeCode(), /^[2-9A-HJKMNP-Z]{8}$/);
});

test("a friend takes the challenge once; codes ignore case and spaces", () => {
  const { b, sent } = book();
  const c = b.create("ada");
  assert.equal(c.state, "open");
  assert.equal(b.get(" code1 ")?.from, "ada");
  assert.equal(b.take("code1", "bo").from, "ada");
  assert.equal(b.size, 0);
  assert.throws(() => b.take("CODE1", "cy"), /expired or was cancelled/);
  assert.deepEqual(sent, []); // taking it is reported by match:found, not a close
});

test("you cannot accept your own challenge", () => {
  const { b } = book();
  b.create("ada");
  assert.throws(() => b.take("CODE1", "ada"), /your own challenge/);
  assert.equal(b.size, 1);
});

test("a new link replaces the old one, and the creator is told", () => {
  const { b, sent } = book();
  b.create("ada");
  b.create("ada");
  assert.equal(b.get("CODE1"), null);
  assert.equal(b.get("CODE2")?.from, "ada");
  assert.deepEqual(sent.map(([u, s]) => [u, s.code, s.reason]), [["ada", "CODE1", "cancelled"]]);
});

test("links lapse after the ttl", () => {
  const { b, sent, advance } = book(5_000);
  b.create("ada");
  advance(5_000);
  assert.equal(b.get("CODE1"), null);
  assert.equal(sent[0][1].reason, "expired");
  assert.equal(b.size, 0);
});

test("closeFor withdraws the player's link (queueing, leaving, starting another match)", () => {
  const { b, sent } = book();
  b.create("ada");
  b.closeFor("bo", "cancelled"); // no link: nothing happens
  b.closeFor("ada", "started");
  assert.equal(b.size, 0);
  assert.deepEqual(sent.map(([, s]) => s.reason), ["started"]);
});
