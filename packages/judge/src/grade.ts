import type { Verdict } from "@codeza/shared";
import type { JudgeResult } from "./types";

export interface GradableTest {
  id: string;
  isSample: boolean;
  isLarge: boolean;
}

export interface Grade {
  verdict: Verdict;
  passed: number;
  total: number;
  /** 1-based index of the first failing test. */
  failedTest?: number;
  /** Safe to show to the player: never contains hidden test data. */
  message?: string;
  maxRuntimeMs: number;
  largeRuntimeMs: number;
}

/** Turns raw sandbox output into a submission verdict. `tests` must be in judging order. */
export function grade(tests: GradableTest[], result: JudgeResult): Grade {
  const total = tests.length;
  if (result.internalError) {
    return { verdict: "INTERNAL_ERROR", passed: 0, total, message: "The judge failed. Please resubmit.", maxRuntimeMs: 0, largeRuntimeMs: 0 };
  }
  if (result.compileError) {
    return { verdict: "COMPILE_ERROR", passed: 0, total, message: result.compileError, maxRuntimeMs: 0, largeRuntimeMs: 0 };
  }
  const byId = new Map(result.tests.map((t) => [t.id, t]));
  let passed = 0;
  let maxRuntimeMs = 0;
  let largeRuntimeMs = 0;
  for (let i = 0; i < tests.length; i++) {
    const meta = tests[i];
    const r = byId.get(meta.id);
    if (!r) {
      return { verdict: "INTERNAL_ERROR", passed, total, failedTest: i + 1, message: "The judge stopped early. Please resubmit.", maxRuntimeMs, largeRuntimeMs };
    }
    maxRuntimeMs = Math.max(maxRuntimeMs, r.cpuMs);
    if (meta.isLarge) largeRuntimeMs += r.cpuMs;
    if (r.verdict !== "ACCEPTED") {
      const message = meta.isSample ? (r.message ?? undefined) : undefined;
      return { verdict: r.verdict, passed, total, failedTest: i + 1, message, maxRuntimeMs, largeRuntimeMs };
    }
    passed++;
  }
  return { verdict: "ACCEPTED", passed, total, maxRuntimeMs, largeRuntimeMs };
}
