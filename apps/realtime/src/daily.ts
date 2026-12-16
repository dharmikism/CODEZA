import { randomUUID } from "node:crypto";
import { dailyProblemId, prisma } from "@codeza/db";
import type { Executor } from "@codeza/judge";
import { GAME, londonDay, type DailyRequest, type SubmissionDTO } from "@codeza/shared";
import { UserError } from "./errors";
import { checkCode, judgeCode, loadProblem, runExamples } from "./judging";

export class DailyPractice {
  private busy = new Set<string>();
  private cooldown = new Set<string>();

  constructor(private readonly executor: Executor, private readonly inMatch: (userId: string) => boolean) {}

  // Lock per account before the first await, including across tabs and reconnects.
  private async evaluate<T>(userId: string, request: DailyRequest, kind: "run" | "submit",
    work: (problemId: string, code: string, day: string, received: number) => Promise<T>) {
    const received = Date.now();
    const day = londonDay(received);
    if (request?.day !== day) throw new UserError("The daily problem has changed. Refresh to load today's challenge.");
    if (this.inMatch(userId)) throw new UserError("Finish your rated match before practising.");
    const code = checkCode(request.code);
    const key = userId + ":" + kind;
    if (this.busy.has(userId)) throw new UserError("Your previous run is still being judged.");
    if (this.cooldown.has(key)) throw new UserError("Wait a moment before trying again.");
    this.busy.add(userId);
    this.cooldown.add(key);
    setTimeout(() => this.cooldown.delete(key), kind === "submit" ? GAME.submitCooldownMs : 2000).unref();
    try {
      const problemId = await dailyProblemId(day);
      if (!problemId) throw new UserError("No daily problem is available yet.");
      return await work(problemId, code, day, received);
    } finally {
      this.busy.delete(userId);
    }
  }

  run(userId: string, request: DailyRequest & { input?: string }) {
    return this.evaluate(userId, request, "run", async (problemId, code) =>
      runExamples(this.executor, await loadProblem(problemId), code, request.input));
  }

  submit(userId: string, request: DailyRequest): Promise<SubmissionDTO> {
    return this.evaluate(userId, request, "submit", async (problemId, code, day, submittedAt) => {
      const id = randomUUID();
      const result = await judgeCode(this.executor, await loadProblem(problemId), code, id);
      if (result.verdict === "ACCEPTED") {
        // Re-submitting or losing the acknowledgement cannot double-credit a solve.
        await prisma.dailySolve.createMany({
          data: [{ userId, day, solvedAt: new Date(submittedAt) }],
          skipDuplicates: true,
        });
      }
      return {
        id, submittedAt, verdict: result.verdict, passed: result.passed, total: result.total,
        failedTest: result.failedTest, message: result.message, runtimeMs: result.maxRuntimeMs,
      };
    });
  }
}
