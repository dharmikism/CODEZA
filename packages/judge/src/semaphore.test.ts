import { test } from "node:test";
import assert from "node:assert/strict";
import { Semaphore } from "./semaphore";

test("never runs more than the limit, even when callers arrive as slots free up", async () => {
  const sem = new Semaphore(2);
  let now = 0;
  let peak = 0;
  const job = (ms: number) =>
    sem.use(async () => {
      peak = Math.max(peak, ++now);
      await new Promise((r) => setTimeout(r, ms));
      now--;
    });
  const all: Promise<void>[] = [];
  for (let i = 0; i < 6; i++) all.push(job(5));
  // Queue more work right as the first jobs finish.
  setTimeout(() => {
    for (let i = 0; i < 6; i++) all.push(job(1));
  }, 5);
  await new Promise((r) => setTimeout(r, 10));
  await Promise.all(all);
  assert.equal(peak, 2);
  assert.equal(sem.running, 0);
});
