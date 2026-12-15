import { test } from "node:test";
import assert from "node:assert/strict";
import type { RematchStatusDTO } from "@codeza/shared";
import { RematchBook } from "./rematch";

function setup(ttlMs = 60_000) {
  let now = 1_000_000;
  const sent: [string, RematchStatusDTO][] = [];
  const book = new RematchBook((u, s) => sent.push([u, s]), ttlMs, () => now);
  return { book, sent, advance: (ms: number) => (now += ms) };
}

test("rematch: first request waits and offers to the opponent; the second accepts", () => {
  const { book, sent } = setup();
  book.open("m1", ["a", "b"]);
  const first = book.request("m1", "a");
  assert.equal(first.state, "waiting");
  assert.deepEqual(
    sent.map(([u, s]) => [u, s.state]),
    [
      ["b", "offered"],
      ["a", "waiting"],
    ],
  );
  assert.equal(book.statusFor("m1", "b")?.state, "offered");
  const second = book.request("m1", "b");
  assert.deepEqual(second, { state: "accepted", players: ["a", "b"] });
  assert.equal(book.size, 0);
  assert.throws(() => book.request("m1", "a"), /closed/);
});

test("rematch: asking twice yourself does not accept", () => {
  const { book } = setup();
  book.open("m1", ["a", "b"]);
  book.request("m1", "a");
  assert.equal(book.request("m1", "a").state, "waiting");
  assert.equal(book.size, 1);
});

test("rematch: strangers and unknown matches are refused", () => {
  const { book } = setup();
  book.open("m1", ["a", "b"]);
  assert.throws(() => book.request("m1", "c"), /did not play/);
  assert.throws(() => book.request("nope", "a"), /closed/);
});

test("rematch: declining closes it for both", () => {
  const { book, sent } = setup();
  book.open("m1", ["a", "b"]);
  book.request("m1", "a");
  sent.length = 0;
  book.close("m1", "declined");
  assert.deepEqual(
    sent.map(([u, s]) => [u, s.state, s.reason]),
    [
      ["a", "closed", "declined"],
      ["b", "closed", "declined"],
    ],
  );
  assert.throws(() => book.request("m1", "b"), /closed/);
});

test("rematch: the window lapses", () => {
  const { book, advance } = setup(1_000);
  book.open("m1", ["a", "b"]);
  book.request("m1", "a");
  advance(1_001);
  assert.throws(() => book.request("m1", "b"), /closed/);
  assert.equal(book.size, 0);
});

test("rematch: queueing again closes every offer involving that player", () => {
  const { book } = setup();
  book.open("m1", ["a", "b"]);
  book.open("m2", ["c", "a"]);
  book.open("m3", ["c", "d"]);
  book.closeAllFor("a", "left");
  assert.equal(book.size, 1);
  assert.equal(book.request("m3", "c").state, "waiting");
});

test("rematch: the answer countdown starts at the first request, not when the match ends", () => {
  const { book, advance } = setup(1_000);
  book.open("m1", ["a", "b"]);
  advance(5_000); // players read the result for a while
  const w = book.request("m1", "a");
  assert.equal(w.state, "waiting");
  if (w.state === "waiting") assert.equal(w.status.expiresAt, 1_000_000 + 5_000 + 1_000);
  advance(500);
  assert.equal(book.request("m1", "b").state, "accepted");
});
