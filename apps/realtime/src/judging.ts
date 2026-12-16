import { prisma } from "@codeza/db";
import { type Executor, grade } from "@codeza/judge";
import type { ProblemDTO, SampleRunDTO } from "@codeza/shared";
import { UserError } from "./errors";

export const MAX_CODE = 64 * 1024;

export interface LoadedProblem {
  id: string;
  dto: ProblemDTO;
  timeLimitMs: number;
  memoryLimitMb: number;
  tests: { id: string; input: string; expected: string; isSample: boolean; isLarge: boolean }[];
}

const problems = new Map<string, LoadedProblem>();

export async function loadProblem(id: string): Promise<LoadedProblem> {
  const cached = problems.get(id);
  if (cached) return cached;
  const p = await prisma.problem.findUniqueOrThrow({ where: { id }, include: { testCases: { orderBy: { ordinal: "asc" } } } });
  const loaded: LoadedProblem = {
    id: p.id,
    timeLimitMs: p.timeLimitMs,
    memoryLimitMb: p.memoryLimitMb,
    dto: {
      slug: p.slug,
      title: p.title,
      statement: p.statement,
      difficulty: p.difficulty,
      starterCode: p.starterCode,
      timeLimitMs: p.timeLimitMs,
      memoryLimitMb: p.memoryLimitMb,
      samples: p.testCases.filter((t) => t.isSample).map((t) => ({ input: t.input, expected: t.expected })),
    },
    tests: p.testCases.map((t) => ({ id: t.id, input: t.input, expected: t.expected, isSample: t.isSample, isLarge: t.isLarge })),
  };
  problems.set(id, loaded);
  return loaded;
}

export function checkCode(code: unknown): string {
  if (typeof code !== "string" || !code.trim()) throw new UserError("Write some code first");
  if (code.length > MAX_CODE) throw new UserError("Code is too long (64 KB max)");
  return code;
}

export async function runExamples(executor: Executor, problem: LoadedProblem, code: string, customInput?: unknown): Promise<SampleRunDTO> {
  const custom = typeof customInput === "string";
  if (custom && customInput.length > MAX_CODE) throw new UserError("Input is too long (64 KB max)");
  const samples = custom
    ? [{ id: "custom", input: customInput, expected: "" }]
    : problem.tests.filter((t) => t.isSample);
  const res = await executor.run({
    language: "python",
    code,
    timeLimitMs: problem.timeLimitMs,
    memoryLimitMb: problem.memoryLimitMb,
    tests: samples.map((t) => ({ id: t.id, input: t.input, expected: t.expected })),
    stopOnFirstFailure: false,
    returnOutput: true,
  });
  if (res.internalError) throw new UserError("The judge is unavailable. Please try again shortly.");
  const byId = new Map(res.tests.map((t) => [t.id, t]));
  return {
    custom,
    compileError: res.compileError,
    tests: res.compileError
      ? []
      : samples.map((s, i) => {
          const r = byId.get(s.id);
          // Custom input has no expected output: a clean exit counts as success.
          const verdict = r ? (custom && r.verdict === "WRONG_ANSWER" ? "ACCEPTED" : r.verdict) : "INTERNAL_ERROR";
          return {
            index: i + 1,
            verdict,
            input: s.input,
            expected: s.expected,
            stdout: r?.stdout ?? "",
            stderr: r?.stderr ?? "",
            cpuMs: r?.cpuMs ?? 0,
            message: r?.message,
          };
        }),
  };
}

export async function judgeCode(executor: Executor, problem: LoadedProblem, code: string, submissionId: string) {
  if (!problem.tests.some((t) => !t.isSample)) throw new UserError("This problem has no hidden tests available.");
  const result = await executor.run({
    language: "python",
    code,
    timeLimitMs: problem.timeLimitMs,
    memoryLimitMb: problem.memoryLimitMb,
    tests: problem.tests.map((t) => ({ id: t.id, input: t.input, expected: t.expected })),
    stopOnFirstFailure: true,
    returnOutput: false,
  });
  if (result.internalError) console.error(`[judge] ${submissionId}: ${result.internalError}`);
  return grade(problem.tests, result);
}
