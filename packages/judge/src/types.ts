export type TestVerdict = "ACCEPTED" | "WRONG_ANSWER" | "TIME_LIMIT" | "MEMORY_LIMIT" | "RUNTIME_ERROR";

export interface JudgeTest {
  id: string;
  input: string;
  expected: string;
}

export interface JudgeJob {
  language: "python";
  code: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  tests: JudgeTest[];
  stopOnFirstFailure: boolean;
  /** Echo stdout/stderr per test (only for sample runs). */
  returnOutput: boolean;
}

export interface TestRunResult {
  id: string;
  verdict: TestVerdict;
  cpuMs: number;
  wallMs: number;
  memKb: number;
  stdout?: string;
  stderr?: string;
  message?: string;
}

export interface JudgeResult {
  compileError: string | null;
  tests: TestRunResult[];
  /** Set when the sandbox itself failed (Docker down, image missing, ...). */
  internalError?: string;
}

/** Anything that can run a job: the Docker sandbox, Judge0, a remote worker pool... */
export interface Executor {
  readonly name: string;
  run(job: JudgeJob): Promise<JudgeResult>;
}
