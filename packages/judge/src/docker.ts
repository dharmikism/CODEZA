import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { Executor, JudgeJob, JudgeResult } from "./types";
import { Semaphore } from "./semaphore";

export interface DockerExecutorOptions {
  image?: string;
  concurrency?: number;
  dockerBin?: string;
  /** Extra memory for the harness process itself, on top of the per-test limit. */
  harnessOverheadMb?: number;
  /** Container runtime, e.g. "runsc" (gVisor) for a second wall around untrusted code. Default: RUNNER_RUNTIME, else Docker's default. */
  runtime?: string;
}

/**
 * Runs each job in a fresh, locked-down container:
 * no network, read-only root, tmpfs workdir, no capabilities, pid/memory/cpu caps, non-root user.
 */
export class DockerExecutor implements Executor {
  readonly name = "docker";
  private readonly image: string;
  private readonly docker: string;
  private readonly overhead: number;
  private readonly sem: Semaphore;
  private readonly runtime: string;

  constructor(opts: DockerExecutorOptions = {}) {
    this.image = opts.image ?? process.env.RUNNER_IMAGE ?? "codeza-runner:latest";
    this.docker = opts.dockerBin ?? "docker";
    this.overhead = opts.harnessOverheadMb ?? 128;
    this.runtime = (opts.runtime ?? process.env.RUNNER_RUNTIME ?? "").trim();
    this.sem = new Semaphore(opts.concurrency ?? Number(process.env.JUDGE_CONCURRENCY ?? 4));
  }

  get queued() {
    return this.sem.pending;
  }

  /** Checks that Docker answers and the runner image exists. Returns a fix-it message, or null if all is well. */
  preflight(): Promise<string | null> {
    return new Promise((resolve) => {
      const child = spawn(this.docker, ["image", "inspect", "--format", "{{.Id}}", this.image], { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
      let err = "";
      child.stderr.setEncoding("utf8").on("data", (d: string) => (err += d));
      child.on("error", () => resolve("The docker CLI was not found. Install Docker Desktop and make sure `docker` is on PATH."));
      child.on("close", (code) => {
        if (code === 0) return resolve(null);
        if (!/no such image/i.test(err) && /daemon|pipe|connect/i.test(err)) return resolve("Docker is not running. Start Docker Desktop; submissions will fail until then.");
        resolve(`Sandbox image ${this.image} is missing. Run: npm run runner:build`);
      });
    });
  }

  run(job: JudgeJob): Promise<JudgeResult> {
    return this.sem.use(() => this.runNow(job));
  }

  private runNow(job: JudgeJob): Promise<JudgeResult> {
    const name = `codeza-run-${randomUUID().slice(0, 12)}`;
    const memMb = job.memoryLimitMb + this.overhead;
    const args = [
      "run", "--rm", "-i",
      "--name", name,
      "--network", "none",
      "--read-only",
      "--tmpfs", "/work:rw,size=64m,uid=65534,gid=65534",
      "--tmpfs", "/tmp:rw,size=16m,uid=65534,gid=65534",
      "--cap-drop", "ALL",
      "--security-opt", "no-new-privileges",
      "--pids-limit", "64",
      "--memory", `${memMb}m`,
      "--memory-swap", `${memMb}m`,
      "--cpus", "1",
      "--ulimit", "nofile=128:128",
      ...(this.runtime ? ["--runtime", this.runtime] : []),
      this.image,
    ];
    // Worst case: every test hits the wall-clock guard in the harness, plus container start-up.
    const perTest = (job.timeLimitMs / 1000) * 3 + 1.5;
    const budgetMs = Math.ceil((job.tests.length * perTest + 15) * 1000);

    return new Promise<JudgeResult>((resolve) => {
      const child = spawn(this.docker, args, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
      let out = "";
      let err = "";
      let settled = false;
      const finish = (r: JudgeResult) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(r);
      };
      const timer = setTimeout(() => {
        spawn(this.docker, ["kill", name], { stdio: "ignore", windowsHide: true });
        finish({ compileError: null, tests: [], internalError: `Sandbox exceeded its ${budgetMs} ms budget` });
      }, budgetMs);

      child.stdout.setEncoding("utf8").on("data", (d: string) => {
        if (out.length < 32 * 1024 * 1024) out += d;
      });
      child.stderr.setEncoding("utf8").on("data", (d: string) => {
        if (err.length < 64 * 1024) err += d;
      });
      child.on("error", (e) => finish({ compileError: null, tests: [], internalError: `Cannot start docker: ${e.message}` }));
      child.on("close", (code) => {
        try {
          const parsed = JSON.parse(out.trim().split("\n").pop() ?? "") as JudgeResult & { fatal?: string };
          if (parsed.fatal) finish({ compileError: null, tests: [], internalError: parsed.fatal });
          else finish({ compileError: parsed.compileError ?? null, tests: parsed.tests ?? [] });
        } catch {
          finish({
            compileError: null,
            tests: [],
            internalError: `Sandbox exited with code ${code}: ${err.trim().slice(0, 500) || "no output"}`,
          });
        }
      });

      child.stdin.on("error", () => {}); // container died early; reported via close
      child.stdin.end(
        JSON.stringify({
          code: job.code,
          timeLimitMs: job.timeLimitMs,
          memoryLimitMb: job.memoryLimitMb,
          stopOnFirstFailure: job.stopOnFirstFailure,
          returnOutput: job.returnOutput,
          tests: job.tests,
        }),
      );
    });
  }
}
