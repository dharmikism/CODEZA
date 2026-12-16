import assert from "node:assert/strict";
import { test } from "node:test";
import { londonDay, shiftDay } from "@codeza/shared";
import { DailyPractice } from "./daily";

test("daily rejects stale or future dates, active matches and invalid code before any judging", async () => {
  const daily = new DailyPractice({ name: "unused", run: async () => assert.fail("unexpected job") }, (id) => id === "playing");
  const request = { day: londonDay(), code: "print(1)" };
  for (const delta of [-1, 1]) {
    await assert.rejects(daily.submit("user", { ...request, day: shiftDay(request.day, delta) }), /changed/);
  }
  await assert.rejects(daily.run("playing", request), /rated match/);
  await assert.rejects(daily.run("user", { ...request, code: " " }), /Write some code/);
  await assert.rejects(daily.submit("user", { ...request, code: "x".repeat(65537) }), /too long/);
});
