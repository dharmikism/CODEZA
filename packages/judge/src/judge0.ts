import type { Executor, JudgeJob, JudgeResult, TestRunResult, TestVerdict } from "./types";

/**
 * Optional executor for a Judge0 CE instance (set JUDGE_EXECUTOR=judge0 and JUDGE0_URL).
 * Not used by default: Judge0's isolate sandbox needs cgroup v1, which Docker Desktop
 * on Windows/macOS (cgroup v2) does not provide. Useful on a Linux host or a hosted Judge0.
 */
const PYTHON3_ID = Number(process.env.JUDGE0_PYTHON_ID ?? 71);

const STATUS: Record<number, TestVerdict> = {
  3: "ACCEPTED",
  4: "WRONG_ANSWER",
  5: "TIME_LIMIT",
  // 6 is compilation error (not applicable to Python)
  7: "RUNTIME_ERROR", 8: "RUNTIME_ERROR", 9: "RUNTIME_ERROR", 10: "RUNTIME_ERROR",
  11: "RUNTIME_ERROR", 12: "RUNTIME_ERROR",
};

export class Judge0Executor implements Executor {
  readonly name = "judge0";
  constructor(private readonly baseUrl = process.env.JUDGE0_URL ?? "http://localhost:2358") {}

  async run(job: JudgeJob): Promise<JudgeResult> {
    const tests: TestRunResult[] = [];
    for (const t of job.tests) {
      const res = await fetch(`${this.baseUrl}/submissions?base64_encoded=false&wait=true`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          language_id: PYTHON3_ID,
          source_code: job.code,
          stdin: t.input,
          expected_output: t.expected,
          cpu_time_limit: job.timeLimitMs / 1000,
          memory_limit: job.memoryLimitMb * 1024,
        }),
      });
      if (!res.ok) return { compileError: null, tests, internalError: `Judge0 HTTP ${res.status}` };
      const r = (await res.json()) as {
        status: { id: number };
        time: string | null;
        memory: number | null;
        stdout: string | null;
        stderr: string | null;
      };
      if (r.status.id === 1 || r.status.id === 2 || r.status.id >= 13) {
        return { compileError: null, tests, internalError: `Judge0 status ${r.status.id}` };
      }
      if ((r.stderr ?? "").includes("SyntaxError") && tests.length === 0) {
        return { compileError: (r.stderr ?? "").trim().split("\n").pop() ?? "SyntaxError", tests: [] };
      }
      const verdict = (r.stderr ?? "").includes("MemoryError") ? "MEMORY_LIMIT" : (STATUS[r.status.id] ?? "RUNTIME_ERROR");
      const cpuMs = Math.round(Number(r.time ?? 0) * 1000);
      tests.push({
        id: t.id,
        verdict,
        cpuMs,
        wallMs: cpuMs,
        memKb: r.memory ?? 0,
        ...(job.returnOutput ? { stdout: r.stdout ?? "", stderr: r.stderr ?? "" } : {}),
      });
      if (job.stopOnFirstFailure && verdict !== "ACCEPTED") break;
    }
    return { compileError: null, tests };
  }
}
