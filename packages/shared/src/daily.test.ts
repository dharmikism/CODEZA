import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyStats, londonDay, nextReset, shiftDay } from "./daily";

test("UK dates use padded ISO calendar keys, even when the UTC date differs", () => {
  assert.equal(londonDay(Date.parse("2026-03-31T23:00:00Z")), "2026-04-01");
  assert.equal(londonDay(Date.parse("2026-01-01T23:59:59Z")), "2026-01-01");
});

test("London day rolls over at UK midnight even when clocks change", () => {
  for (const [day, reset] of [
    ["2026-03-29", "2026-03-29T23:00:00Z"],
    ["2026-10-25", "2026-10-26T00:00:00Z"],
    ["2026-07-31", "2026-07-31T23:00:00Z"],
    ["2026-12-31", "2027-01-01T00:00:00Z"],
  ]) {
    assert.equal(nextReset(day), Date.parse(reset));
    assert.equal(londonDay(nextReset(day) - 1), day);
    assert.equal(londonDay(nextReset(day)), shiftDay(day, 1));
  }
});

test("one credit per date, grace through today, best streak survives a missed day", () => {
  const days = ["2024-03-01", "2024-02-28", "2024-02-29", "2024-03-01"];
  assert.deepEqual(dailyStats([], "2024-03-01"), { current: 0, best: 0, total: 0, todaySolved: false });
  assert.deepEqual(dailyStats(days, "2024-03-01"), { current: 3, best: 3, total: 3, todaySolved: true });
  assert.equal(dailyStats(days, "2024-03-02").current, 3);
  assert.equal(dailyStats(days, "2024-03-03").current, 0);
  assert.deepEqual(dailyStats([...days, "2024-03-03"], "2024-03-03"), { current: 1, best: 3, total: 4, todaySolved: true });
});

test("a query straddling UK midnight keeps its original daily streak and totals", () => {
  const days = ["2026-10-26", "2026-10-25", "2026-10-24"];
  assert.deepEqual(dailyStats(days, "2026-10-25"), { current: 2, best: 2, total: 2, todaySolved: true });
  assert.deepEqual(dailyStats(days, "2026-10-26"), { current: 3, best: 3, total: 3, todaySolved: true });
});
