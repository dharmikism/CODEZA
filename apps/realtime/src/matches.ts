import { prisma, type Prisma } from "@codeza/db";
import { createExecutor, grade, type Executor } from "@codeza/judge";
import {
  GAME,
  decideBetweenAccepted,
  glicko2Update,
  tierOf,
  type AcceptedAttempt,
  type AntiCheatEventDTO,
  type AntiCheatType,
  type EndReason,
  type MatchResultDTO,
  type MatchStateDTO,
  type OpponentActivity,
  type OpponentStatusDTO,
  type PlayerResult,
  type ProblemDTO,
  type SampleRunDTO,
  type ServerToClientEvents,
  type SubmissionDTO,
  type Verdict,
} from "@codeza/shared";
import { env } from "./env";
import { UserError } from "./errors";
import type { QueueEntry } from "./matchmaking";

type Emit = <E extends keyof ServerToClientEvents>(userId: string, event: E, ...args: Parameters<ServerToClientEvents[E]>) => void;

interface LoadedProblem {
  id: string;
  dto: ProblemDTO;
  timeLimitMs: number;
  memoryLimitMb: number;
  tests: { id: string; input: string; expected: string; isSample: boolean; isLarge: boolean }[];
}

interface PlayerState {
  userId: string;
  username: string;
  rating: number;
  rd: number;
  volatility: number;
  sockets: number;
  joined: boolean;
  activity: OpponentActivity;
  typingTimer: NodeJS.Timeout | null;
  graceTimer: NodeJS.Timeout | null;
  submissions: number;
  lastVerdict: Verdict | null;
  bestPassed: number;
  solved: AcceptedAttempt | null;
  /** submissionId → server receive time, for submissions still being judged. */
  pending: Map<string, number>;
  running: number;
  lastSubmitAt: number;
  lastRunAt: number;
  draft: string | null;
  draftTimer: NodeJS.Timeout | null;
}

interface ActiveMatch {
  id: string;
  problem: LoadedProblem;
  startedAt: number;
  endsAt: number;
  status: "ACTIVE" | "FINISHED" | "ABORTED";
  players: PlayerState[];
  deadlineTimer: NodeJS.Timeout | null;
  recheckTimer: NodeJS.Timeout | null;
  deadlinePassed: boolean;
  result: MatchResultDTO | null;
}

const MAX_CODE = 64 * 1024;
const RUN_COOLDOWN_MS = 2000;
const ANTICHEAT_TYPES: AntiCheatType[] = ["PASTE", "TAB_HIDDEN", "TAB_VISIBLE", "WINDOW_BLUR", "WINDOW_FOCUS", "LARGE_INSERT"];

export class MatchManager {
  private matches = new Map<string, ActiveMatch>();
  private userMatch = new Map<string, string>();
  private problems = new Map<string, LoadedProblem>();
  private executor: Executor;
  /** Called once per match that finished with a result (not aborted). */
  onEnded: ((matchId: string, players: [string, string]) => void) | null = null;

  constructor(private readonly emit: Emit, executor?: Executor) {
    this.executor = executor ?? createExecutor();
  }

  /** Matches left ACTIVE by a previous server process cannot be resumed: abort them without rating changes. */
  async recoverOnStartup() {
    const { count } = await prisma.match.updateMany({ where: { status: "ACTIVE" }, data: { status: "ABORTED", finishedAt: new Date() } });
    if (count) console.log(`[matches] aborted ${count} match(es) left over from a previous run`);
  }

  activeMatchOf(userId: string): string | null {
    return this.userMatch.get(userId) ?? null;
  }

  get activeCount() {
    return [...this.matches.values()].filter((m) => m.status === "ACTIVE").length;
  }

  // ───────────────────────────── creation ─────────────────────────────

  async create(a: QueueEntry, b: QueueEntry): Promise<string> {
    for (const p of [a, b]) if (this.userMatch.has(p.userId)) throw new Error(`${p.username} is already in a match`);
    const problem = await this.pickProblem([a, b]);
    const startedAt = Date.now();
    const endsAt = startedAt + env.matchDurationMs;
    const row = await prisma.match.create({
      data: {
        startedAt: new Date(startedAt),
        endsAt: new Date(endsAt),
        players: {
          create: [a, b].map((p) => ({
            userId: p.userId,
            problemId: problem.id,
            ratingBefore: p.rating,
            rdBefore: p.rd,
            volBefore: p.volatility,
          })),
        },
      },
    });

    const m: ActiveMatch = {
      id: row.id,
      problem,
      startedAt,
      endsAt,
      status: "ACTIVE",
      players: [a, b].map((p) => this.newPlayer(p)),
      deadlineTimer: null,
      recheckTimer: null,
      deadlinePassed: false,
      result: null,
    };
    m.deadlineTimer = setTimeout(() => {
      m.deadlinePassed = true;
      void this.resolve(m);
    }, endsAt - startedAt);
    this.matches.set(m.id, m);
    for (const p of m.players) {
      this.userMatch.set(p.userId, m.id);
      // Players must open the match page; if they never do, the reconnect grace applies.
      this.startGrace(m, p);
      this.emit(p.userId, "match:found", { matchId: m.id });
    }
    console.log(`[matches] ${m.id}: ${a.username} (${Math.round(a.rating)}) vs ${b.username} (${Math.round(b.rating)}) on ${problem.dto.slug}`);
    return m.id;
  }

  private newPlayer(p: QueueEntry): PlayerState {
    return {
      userId: p.userId,
      username: p.username,
      rating: p.rating,
      rd: p.rd,
      volatility: p.volatility,
      sockets: 0,
      joined: false,
      activity: "idle",
      typingTimer: null,
      graceTimer: null,
      submissions: 0,
      lastVerdict: null,
      bestPassed: 0,
      solved: null,
      pending: new Map(),
      running: 0,
      lastSubmitAt: 0,
      lastRunAt: 0,
      draft: null,
      draftTimer: null,
    };
  }

  private async pickProblem(players: QueueEntry[]): Promise<LoadedProblem> {
    const avg = players.reduce((s, p) => s + p.rating, 0) / players.length;
    const band = avg < 1350 ? [1, 2] : avg < 1600 ? [1, 2, 3] : avg < 1850 ? [2, 3, 4] : [3, 4, 5];
    const recent = await prisma.matchPlayer.findMany({
      where: { userId: { in: players.map((p) => p.userId) } },
      orderBy: { match: { startedAt: "desc" } },
      take: 12,
      select: { problemId: true },
    });
    const seen = new Set(recent.map((r) => r.problemId));
    const all = await prisma.problem.findMany({ where: { status: "ACCEPTED" }, select: { id: true, difficulty: true } });
    if (all.length === 0) throw new Error("No problems in the database. Run `npm run db:seed`.");
    const tiers = [
      all.filter((p) => band.includes(p.difficulty) && !seen.has(p.id)),
      all.filter((p) => !seen.has(p.id)),
      all.filter((p) => band.includes(p.difficulty)),
      all,
    ];
    const pool = tiers.find((t) => t.length > 0)!;
    const choice = pool[Math.floor(Math.random() * pool.length)];
    return this.loadProblem(choice.id);
  }

  private async loadProblem(id: string): Promise<LoadedProblem> {
    const cached = this.problems.get(id);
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
    this.problems.set(id, loaded);
    return loaded;
  }

  // ───────────────────────────── presence ─────────────────────────────

  private playerIn(matchId: string, userId: string): { m: ActiveMatch; p: PlayerState; opp: PlayerState } {
    const m = this.matches.get(matchId);
    if (!m) throw new UserError("Match not found or already over");
    const p = m.players.find((x) => x.userId === userId);
    if (!p) throw new UserError("You are not in this match");
    const opp = m.players.find((x) => x !== p)!;
    return { m, p, opp };
  }

  private requireActive(m: ActiveMatch) {
    if (m.status !== "ACTIVE") throw new UserError("This match is over");
  }

  /** Returns the full state for the match page. Works for live and finished matches. */
  async join(userId: string, matchId: string): Promise<MatchStateDTO> {
    const m = this.matches.get(matchId);
    if (!m) return this.loadArchivedState(userId, matchId);
    const { p, opp } = this.playerIn(matchId, userId);
    const subs = await prisma.submission.findMany({ where: { matchId, userId }, orderBy: { submittedAt: "asc" } });
    return {
      matchId: m.id,
      status: m.status,
      startedAt: m.startedAt,
      endsAt: m.endsAt,
      serverNow: Date.now(),
      problem: m.problem.dto,
      me: this.playerDTO(p),
      opponent: this.playerDTO(opp),
      opponentStatus: this.statusOf(m, opp),
      mySubmissions: subs.map(toSubmissionDTO),
      myDraft: p.draft,
      result: m.result,
    };
  }

  /** A socket of `userId` is now viewing the match. */
  attach(userId: string, matchId: string) {
    const m = this.matches.get(matchId);
    const p = m?.players.find((x) => x.userId === userId);
    if (!m || !p) return;
    p.sockets++;
    p.joined = true;
    if (p.graceTimer) {
      clearTimeout(p.graceTimer);
      p.graceTimer = null;
    }
    if (p.sockets === 1) this.pushStatus(m, p);
  }

  /** A socket of `userId` left the match page or disconnected. */
  detach(userId: string, matchId: string) {
    const m = this.matches.get(matchId);
    const p = m?.players.find((x) => x.userId === userId);
    if (!m || !p) return;
    p.sockets = Math.max(0, p.sockets - 1);
    if (p.sockets === 0 && m.status === "ACTIVE") {
      this.setActivity(m, p, "idle");
      this.pushStatus(m, p);
      this.startGrace(m, p);
    }
  }

  private startGrace(m: ActiveMatch, p: PlayerState) {
    if (p.graceTimer) clearTimeout(p.graceTimer);
    p.graceTimer = setTimeout(() => {
      p.graceTimer = null;
      if (m.status !== "ACTIVE" || p.sockets > 0) return;
      const opp = m.players.find((x) => x !== p)!;
      if (opp.sockets > 0) {
        this.emit(opp.userId, "match:notice", { message: `${p.username} left the match.` });
        void this.finalize(m, opp.userId, "DISCONNECT");
      } else {
        void this.abort(m);
      }
    }, env.reconnectGraceMs);
  }

  activity(userId: string, matchId: string, typing: boolean) {
    const m = this.matches.get(matchId);
    const p = m?.players.find((x) => x.userId === userId);
    if (!m || !p || m.status !== "ACTIVE") return;
    if (p.typingTimer) clearTimeout(p.typingTimer);
    if (typing) {
      p.typingTimer = setTimeout(() => this.setActivity(m, p, "idle"), 2500);
      if (p.activity === "idle") this.setActivity(m, p, "typing");
    } else if (p.activity === "typing") {
      this.setActivity(m, p, "idle");
    }
  }

  private setActivity(m: ActiveMatch, p: PlayerState, activity: OpponentActivity) {
    // Judging / running take priority over typing.
    const next: OpponentActivity = p.pending.size > 0 ? "judging" : p.running > 0 ? "running" : activity;
    if (p.activity === next) return;
    p.activity = next;
    this.pushStatus(m, p);
  }

  draft(userId: string, matchId: string, code: string) {
    const m = this.matches.get(matchId);
    const p = m?.players.find((x) => x.userId === userId);
    if (!m || !p || m.status !== "ACTIVE" || typeof code !== "string" || code.length > MAX_CODE) return;
    p.draft = code;
    if (!p.draftTimer) {
      p.draftTimer = setTimeout(() => {
        p.draftTimer = null;
        prisma.matchPlayer
          .update({ where: { matchId_userId: { matchId, userId } }, data: { draft: p.draft } })
          .catch((e) => console.error("[matches] draft save failed", e));
      }, 5000);
    }
  }

  // ───────────────────────────── code ─────────────────────────────

  private checkCode(code: unknown): string {
    if (typeof code !== "string" || !code.trim()) throw new UserError("Write some code first");
    if (code.length > MAX_CODE) throw new UserError("Code is too long (64 KB max)");
    return code;
  }

  async runSamples(userId: string, matchId: string, rawCode: unknown, customInput?: unknown): Promise<SampleRunDTO> {
    const { m, p } = this.playerIn(matchId, userId);
    this.requireActive(m);
    const code = this.checkCode(rawCode);
    const custom = typeof customInput === "string";
    if (custom && customInput.length > MAX_CODE) throw new UserError("Input is too long (64 KB max)");
    const now = Date.now();
    if (now - p.lastRunAt < RUN_COOLDOWN_MS) throw new UserError("Slow down a little");
    if (p.running > 0) throw new UserError("Your previous run is still going");
    p.lastRunAt = now;
    p.running++;
    this.setActivity(m, p, "running");
    try {
      const samples = custom
        ? [{ id: "custom", input: customInput as string, expected: "" }]
        : m.problem.tests.filter((t) => t.isSample);
      const res = await this.executor.run({
        language: "python",
        code,
        timeLimitMs: m.problem.timeLimitMs,
        memoryLimitMb: m.problem.memoryLimitMb,
        tests: samples.map((t) => ({ id: t.id, input: t.input, expected: t.expected })),
        stopOnFirstFailure: false,
        returnOutput: true,
      });
      if (res.internalError) throw new UserError("The judge is unavailable. Is Docker running?");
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
    } finally {
      p.running--;
      this.setActivity(m, p, "idle");
    }
  }

  async submit(userId: string, matchId: string, rawCode: unknown): Promise<SubmissionDTO> {
    const { m, p, opp } = this.playerIn(matchId, userId);
    this.requireActive(m);
    const code = this.checkCode(rawCode);
    const submittedAt = Date.now();
    if (m.deadlinePassed || submittedAt >= m.endsAt) throw new UserError("Time is up");
    if (p.solved) throw new UserError("You already solved it. Waiting for the result.");
    if (submittedAt - p.lastSubmitAt < GAME.submitCooldownMs) throw new UserError("Wait a moment before submitting again");
    if (p.pending.size > 0) throw new UserError("Your previous submission is still being judged");
    p.lastSubmitAt = submittedAt;

    // Count it as pending *before* the DB write, so resolve() never finalizes the match
    // while a submission inside the tie window is still being recorded.
    const provisional = `pending-${submittedAt}`;
    p.pending.set(provisional, submittedAt);
    const total = m.problem.tests.length;
    let row: { id: string };
    try {
      row = await prisma.submission.create({
        data: { matchId, userId, problemId: m.problem.id, code, submittedAt: new Date(submittedAt), total },
      });
    } catch (err) {
      p.pending.delete(provisional);
      void this.resolve(m);
      throw err;
    }
    p.pending.delete(provisional);
    p.pending.set(row.id, submittedAt);
    p.submissions++;
    this.setActivity(m, p, "judging");
    this.pushStatus(m, p);
    void this.judge(m, p, row.id, submittedAt, code);
    void opp; // opponent is notified through pushStatus
    return { id: row.id, verdict: "QUEUED", passed: 0, total, submittedAt };
  }

  private async judge(m: ActiveMatch, p: PlayerState, submissionId: string, submittedAt: number, code: string) {
    let dto: SubmissionDTO;
    try {
      await prisma.submission.update({ where: { id: submissionId }, data: { verdict: "RUNNING" } });
      const result = await this.executor.run({
        language: "python",
        code,
        timeLimitMs: m.problem.timeLimitMs,
        memoryLimitMb: m.problem.memoryLimitMb,
        tests: m.problem.tests.map((t) => ({ id: t.id, input: t.input, expected: t.expected })),
        stopOnFirstFailure: true,
        returnOutput: false,
      });
      if (result.internalError) console.error(`[judge] ${submissionId}: ${result.internalError}`);
      const g = grade(m.problem.tests, result);
      const saved = await prisma.submission.update({
        where: { id: submissionId },
        data: {
          verdict: g.verdict,
          passed: g.passed,
          total: g.total,
          failedTest: g.failedTest,
          message: g.message,
          maxRuntimeMs: g.maxRuntimeMs,
          largeRuntimeMs: g.largeRuntimeMs,
          judgedAt: new Date(),
        },
      });
      dto = toSubmissionDTO(saved);
      if (g.verdict === "ACCEPTED" && !p.solved) {
        p.solved = { userId: p.userId, submittedAt, largeRuntimeMs: g.largeRuntimeMs };
      }
      if (g.verdict !== "INTERNAL_ERROR") {
        p.lastVerdict = g.verdict;
        p.bestPassed = Math.max(p.bestPassed, g.passed);
      }
    } catch (err) {
      console.error(`[judge] ${submissionId} crashed`, err);
      dto = { id: submissionId, verdict: "INTERNAL_ERROR", passed: 0, total: m.problem.tests.length, submittedAt, message: "The judge failed. Please resubmit." };
      await prisma.submission.update({ where: { id: submissionId }, data: { verdict: "INTERNAL_ERROR", judgedAt: new Date() } }).catch(() => {});
    } finally {
      p.pending.delete(submissionId);
    }
    this.emit(p.userId, "match:submission", dto);
    this.setActivity(m, p, "idle");
    this.pushStatus(m, p);
    await this.resolve(m);
  }

  async forfeit(userId: string, matchId: string) {
    const { m, opp } = this.playerIn(matchId, userId);
    this.requireActive(m);
    await this.finalize(m, opp.userId, "FORFEIT");
  }

  // ───────────────────────────── outcome ─────────────────────────────

  /**
   * Decides the match if it can be decided now.
   * - Earliest accepted submission (by server receive time) wins, but only once nothing
   *   submitted before the end of its tie window is still being judged, and that window has passed.
   * - Two accepted submissions within the window: faster runtime on large tests wins.
   * - Nobody solved by the deadline (and nothing pending): draw.
   */
  private async resolve(m: ActiveMatch) {
    if (m.status !== "ACTIVE") return;
    const now = Date.now();
    const solved = m.players.filter((p) => p.solved);

    if (solved.length === 2) {
      const d = decideBetweenAccepted(solved[0].solved!, solved[1].solved!);
      return this.finalize(m, d.winnerId, d.reason);
    }
    if (solved.length === 1) {
      const a = solved[0];
      const b = m.players.find((p) => p !== a)!;
      const windowEnd = a.solved!.submittedAt + GAME.tieWindowMs;
      const bMightTie = [...b.pending.values()].some((t) => t <= windowEnd);
      if (bMightTie) return; // judge() calls resolve() again when it finishes
      if (now < windowEnd && !m.deadlinePassed) {
        if (m.recheckTimer) clearTimeout(m.recheckTimer);
        m.recheckTimer = setTimeout(() => void this.resolve(m), windowEnd - now + 10);
        return;
      }
      return this.finalize(m, a.userId, "SOLVED");
    }
    if (m.deadlinePassed && m.players.every((p) => p.pending.size === 0)) {
      return this.finalize(m, null, "TIMEOUT");
    }
  }

  private clearTimers(m: ActiveMatch) {
    for (const t of [m.deadlineTimer, m.recheckTimer]) if (t) clearTimeout(t);
    for (const p of m.players) {
      for (const t of [p.graceTimer, p.typingTimer, p.draftTimer]) if (t) clearTimeout(t);
      p.graceTimer = p.typingTimer = p.draftTimer = null;
    }
  }

  private async finalize(m: ActiveMatch, winnerId: string | null, reason: EndReason) {
    if (m.status !== "ACTIVE") return;
    m.status = "FINISHED";
    this.clearTimers(m);
    const [p1, p2] = m.players;
    const scoreOf = (p: PlayerState) => (winnerId === null ? 0.5 : winnerId === p.userId ? 1 : 0);
    const after = new Map([
      [p1.userId, glicko2Update(p1, p2, scoreOf(p1))],
      [p2.userId, glicko2Update(p2, p1, scoreOf(p2))],
    ]);
    const resultOf = (p: PlayerState): PlayerResult => (winnerId === null ? "DRAW" : winnerId === p.userId ? "WIN" : "LOSS");
    const dbReason = reason === "ABORTED" ? null : reason;

    const save = () =>
      prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        await tx.match.update({
          where: { id: m.id },
          data: { status: "FINISHED", finishedAt: new Date(), winnerId, endReason: dbReason },
        });
        for (const p of m.players) {
          const a = after.get(p.userId)!;
          const r = resultOf(p);
          await tx.matchPlayer.update({
            where: { matchId_userId: { matchId: m.id, userId: p.userId } },
            data: {
              ratingAfter: a.rating,
              rdAfter: a.rd,
              result: r,
              solvedAt: p.solved ? new Date(p.solved.submittedAt) : null,
              largeRuntimeMs: p.solved?.largeRuntimeMs ?? null,
              draft: p.draft,
            },
          });
          await tx.user.update({
            where: { id: p.userId },
            data: {
              rating: a.rating,
              rd: a.rd,
              volatility: a.volatility,
              lastRatedAt: new Date(),
              ...(r === "WIN" ? { wins: { increment: 1 } } : r === "LOSS" ? { losses: { increment: 1 } } : { draws: { increment: 1 } }),
            },
          });
        }
      });
    // Retry briefly; if the result still can't be saved, abort rather than show ratings that don't exist.
    let saved = false;
    for (let attempt = 1; attempt <= 3 && !saved; attempt++) {
      try {
        await save();
        saved = true;
      } catch (err) {
        console.error(`[matches] ${m.id}: failed to save result (attempt ${attempt}/3)`, err);
        if (attempt < 3) await new Promise((r) => setTimeout(r, 500 * attempt));
      }
    }
    if (!saved) {
      for (const p of m.players) this.emit(p.userId, "match:notice", { message: "The result couldn't be saved, so the match was aborted. Ratings are unchanged." });
      return this.abort(m, "could not save the result", true);
    }

    m.result = {
      winnerId,
      endReason: reason,
      players: m.players.map((p) => {
        const a = after.get(p.userId)!;
        return {
          userId: p.userId,
          username: p.username,
          result: resultOf(p),
          ratingBefore: p.rating,
          ratingAfter: a.rating,
          rdBefore: p.rd,
          rdAfter: a.rd,
          tierBefore: tierOf(p.rating, p.rd),
          tierAfter: tierOf(a.rating, a.rd),
          solvedAt: p.solved?.submittedAt ?? null,
          largeRuntimeMs: p.solved?.largeRuntimeMs ?? null,
        };
      }),
    };
    console.log(`[matches] ${m.id}: finished (${reason}), winner ${m.players.find((p) => p.userId === winnerId)?.username ?? "none"}`);
    this.release(m);
  }

  private async abort(m: ActiveMatch, why = "both players gone", force = false) {
    if (m.status !== "ACTIVE" && !force) return;
    m.status = "ABORTED";
    this.clearTimers(m);
    await prisma.match.update({ where: { id: m.id }, data: { status: "ABORTED", finishedAt: new Date() } }).catch(() => {});
    m.result = {
      winnerId: null,
      endReason: "ABORTED",
      players: m.players.map((p) => ({
        userId: p.userId,
        username: p.username,
        result: "DRAW",
        ratingBefore: p.rating,
        ratingAfter: p.rating,
        rdBefore: p.rd,
        rdAfter: p.rd,
        tierBefore: tierOf(p.rating, p.rd),
        tierAfter: tierOf(p.rating, p.rd),
        solvedAt: null,
        largeRuntimeMs: null,
      })),
    };
    console.log(`[matches] ${m.id}: aborted (${why})`);
    this.release(m);
  }

  private release(m: ActiveMatch) {
    for (const p of m.players) {
      if (this.userMatch.get(p.userId) === m.id) this.userMatch.delete(p.userId);
      this.emit(p.userId, "match:end", m.result!);
    }
    if (m.result && m.result.endReason !== "ABORTED") this.onEnded?.(m.id, [m.players[0].userId, m.players[1].userId]);
    // Keep the finished match in memory briefly for late joins, then rely on the database.
    setTimeout(() => this.matches.delete(m.id), 10 * 60_000).unref();
  }

  // ───────────────────────────── anti-cheat ─────────────────────────────

  async recordAntiCheat(userId: string, matchId: string, events: unknown) {
    const m = this.matches.get(matchId);
    if (!m || !m.players.some((p) => p.userId === userId) || !Array.isArray(events)) return;
    const rows = (events as AntiCheatEventDTO[])
      .slice(0, 100)
      // Client clocks can be off, but not by more than a day; anything else is junk.
      .filter((e) => e && ANTICHEAT_TYPES.includes(e.type) && Number.isFinite(e.at) && Math.abs(e.at - Date.now()) < 86_400_000)
      .map((e) => {
        const data = e.data && JSON.stringify(e.data).length <= 1000 ? (e.data as Prisma.InputJsonValue) : undefined;
        return { matchId, userId, type: e.type, clientAt: new Date(e.at), data };
      });
    if (rows.length) await prisma.antiCheatEvent.createMany({ data: rows });
  }

  // ───────────────────────────── DTOs ─────────────────────────────

  private playerDTO(p: { userId: string; username: string; rating: number; rd: number }) {
    return { userId: p.userId, username: p.username, rating: p.rating, rd: p.rd, tier: tierOf(p.rating, p.rd) };
  }

  private statusOf(m: ActiveMatch, p: PlayerState): OpponentStatusDTO {
    return {
      joined: p.joined,
      connected: p.sockets > 0,
      activity: p.activity,
      submissions: p.submissions,
      lastVerdict: p.lastVerdict,
      bestPassed: p.bestPassed,
      total: m.problem.tests.length,
      solved: !!p.solved,
    };
  }

  /** Tell `p`'s opponent about `p`. */
  private pushStatus(m: ActiveMatch, p: PlayerState) {
    const opp = m.players.find((x) => x !== p)!;
    this.emit(opp.userId, "match:opponent", this.statusOf(m, p));
  }

  private async loadArchivedState(userId: string, matchId: string): Promise<MatchStateDTO> {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      include: {
        players: { include: { user: true, problem: { include: { testCases: { where: { isSample: true }, orderBy: { ordinal: "asc" } } } } } },
      },
    });
    if (!match) throw new UserError("Match not found");
    const me = match.players.find((p) => p.userId === userId);
    const opp = match.players.find((p) => p.userId !== userId);
    if (!me || !opp) throw new UserError("You are not in this match");
    const subs = await prisma.submission.findMany({ where: { matchId, userId }, orderBy: { submittedAt: "asc" } });
    const oppSubs = await prisma.submission.findMany({ where: { matchId, userId: opp.userId }, select: { verdict: true, passed: true, total: true } });
    const pr = me.problem;
    const toPlayer = (p: typeof me) => ({ userId: p.userId, username: p.user.username, rating: p.ratingBefore, rd: p.rdBefore, tier: tierOf(p.ratingBefore, p.rdBefore) });
    const reason: EndReason = match.status === "ABORTED" ? "ABORTED" : (match.endReason ?? "ABORTED");
    return {
      matchId: match.id,
      status: match.status,
      startedAt: match.startedAt.getTime(),
      endsAt: match.endsAt.getTime(),
      serverNow: Date.now(),
      problem: {
        slug: pr.slug,
        title: pr.title,
        statement: pr.statement,
        difficulty: pr.difficulty,
        starterCode: pr.starterCode,
        timeLimitMs: pr.timeLimitMs,
        memoryLimitMb: pr.memoryLimitMb,
        samples: pr.testCases.map((t) => ({ input: t.input, expected: t.expected })),
      },
      me: toPlayer(me),
      opponent: toPlayer(opp),
      opponentStatus: {
        joined: true,
        connected: false,
        activity: "idle",
        submissions: oppSubs.length,
        lastVerdict: (oppSubs.at(-1)?.verdict as Verdict | undefined) ?? null,
        bestPassed: Math.max(0, ...oppSubs.map((s) => s.passed)),
        total: oppSubs[0]?.total ?? 0,
        solved: !!opp.solvedAt,
      },
      mySubmissions: subs.map(toSubmissionDTO),
      myDraft: me.draft,
      result:
        match.status === "ACTIVE"
          ? null
          : {
              winnerId: match.winnerId,
              endReason: reason,
              players: [me, opp].map((p) => ({
                userId: p.userId,
                username: p.user.username,
                result: p.result ?? "DRAW",
                ratingBefore: p.ratingBefore,
                ratingAfter: p.ratingAfter ?? p.ratingBefore,
                rdBefore: p.rdBefore,
                rdAfter: p.rdAfter ?? p.rdBefore,
                tierBefore: tierOf(p.ratingBefore, p.rdBefore),
                tierAfter: tierOf(p.ratingAfter ?? p.ratingBefore, p.rdAfter ?? p.rdBefore),
                solvedAt: p.solvedAt?.getTime() ?? null,
                largeRuntimeMs: p.largeRuntimeMs,
              })),
            },
    };
  }
}

function toSubmissionDTO(s: {
  id: string;
  verdict: string;
  passed: number;
  total: number;
  submittedAt: Date;
  failedTest: number | null;
  message: string | null;
  maxRuntimeMs: number | null;
}): SubmissionDTO {
  return {
    id: s.id,
    verdict: s.verdict as Verdict,
    passed: s.passed,
    total: s.total,
    submittedAt: s.submittedAt.getTime(),
    failedTest: s.failedTest ?? undefined,
    message: s.message ?? undefined,
    runtimeMs: s.maxRuntimeMs ?? undefined,
  };
}
