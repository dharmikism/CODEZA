import { test } from "node:test";
import assert from "node:assert/strict";
import { grade } from "./grade";

const meta = [
  { id: "a", isSample: true, isLarge: false },
  { id: "b", isSample: false, isLarge: false },
  { id: "c", isSample: false, isLarge: true },
];
const ok = (id: string, cpuMs = 10) => ({ id, verdict: "ACCEPTED" as const, cpuMs, wallMs: cpuMs, memKb: 1000 });

test("all accepted sums large runtime", () => {
  const g = grade(meta, { compileError: null, tests: [ok("a"), ok("b", 20), ok("c", 300)] });
  assert.equal(g.verdict, "ACCEPTED");
  assert.equal(g.passed, 3);
  assert.equal(g.largeRuntimeMs, 300);
  assert.equal(g.maxRuntimeMs, 300);
});

test("hidden failure does not leak message", () => {
  const g = grade(meta, { compileError: null, tests: [ok("a"), { ...ok("b"), verdict: "RUNTIME_ERROR", message: "secret input 42" }] });
  assert.equal(g.verdict, "RUNTIME_ERROR");
  assert.equal(g.failedTest, 2);
  assert.equal(g.passed, 1);
  assert.equal(g.message, undefined);
});

test("sample failure shows message", () => {
  const g = grade(meta, { compileError: null, tests: [{ ...ok("a"), verdict: "RUNTIME_ERROR", message: "ZeroDivisionError" }] });
  assert.equal(g.message, "ZeroDivisionError");
});

test("compile error", () => {
  const g = grade(meta, { compileError: "SyntaxError", tests: [] });
  assert.equal(g.verdict, "COMPILE_ERROR");
});
