import type { Executor } from "./types";

export interface ValidationInput {
  referenceSolution: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  tests: { id: string; input: string; expected: string }[];
}

export interface ValidationReport {
  ok: boolean;
  /** Human-readable reasons when !ok. */
  problems: string[];
  maxCpuMs: number;
}

/**
 * A problem is only accepted if its author's reference solution passes every test
 * within the limits. Used by the seed script today and by player-authored problems later.
 * `headroom` demands the reference stays under that fraction of the time limit,
 * so a fair solution has room to spare.
 */
export async function validateProblem(executor: Executor, p: ValidationInput, headroom = 0.6): Promise<ValidationReport> {
  if (p.tests.length === 0) return { ok: false, problems: ["Problem has no tests"], maxCpuMs: 0 };
  const res = await executor.run({
    language: "python",
    code: p.referenceSolution,
    timeLimitMs: p.timeLimitMs,
    memoryLimitMb: p.memoryLimitMb,
    tests: p.tests,
    stopOnFirstFailure: false,
    returnOutput: false,
  });
  const problems: string[] = [];
  if (res.internalError) problems.push(`Sandbox error: ${res.internalError}`);
  if (res.compileError) problems.push(`Reference does not compile: ${res.compileError}`);
  let maxCpuMs = 0;
  for (const t of res.tests) {
    maxCpuMs = Math.max(maxCpuMs, t.cpuMs);
    if (t.verdict !== "ACCEPTED") problems.push(`Test ${t.id}: ${t.verdict}${t.message ? ` (${t.message})` : ""}`);
    else if (t.cpuMs > p.timeLimitMs * headroom) {
      problems.push(`Test ${t.id}: reference used ${t.cpuMs} ms, over ${Math.round(headroom * 100)}% of the ${p.timeLimitMs} ms limit`);
    }
  }
  if (!res.internalError && !res.compileError && res.tests.length !== p.tests.length) {
    problems.push(`Only ${res.tests.length}/${p.tests.length} tests ran`);
  }
  return { ok: problems.length === 0, problems, maxCpuMs };
}
