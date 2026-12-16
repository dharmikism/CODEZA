/**
 * Socket.IO contract between the browser and apps/realtime.
 * The server is authoritative for time, submissions and results.
 */
import type { Verdict } from "./verdicts";

export interface PlayerDTO {
  userId: string;
  username: string;
  rating: number;
  rd: number;
  tier: string;
}

export interface ProblemDTO {
  slug: string;
  title: string;
  statement: string; // markdown
  difficulty: number;
  starterCode: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  samples: { input: string; expected: string }[];
}

export interface SubmissionDTO {
  id: string;
  verdict: Verdict;
  passed: number;
  total: number;
  submittedAt: number;
  /** 1-based index of the first failing test (hidden tests are never revealed). */
  failedTest?: number;
  /** Only for syntax errors, or runtime errors on a sample test. */
  message?: string;
  runtimeMs?: number;
}

export type OpponentActivity = "idle" | "typing" | "running" | "judging";

export interface OpponentStatusDTO {
  /** Has opened the match page at least once. */
  joined: boolean;
  connected: boolean;
  activity: OpponentActivity;
  submissions: number;
  lastVerdict: Verdict | null;
  bestPassed: number;
  total: number;
  solved: boolean;
}

export type EndReason = "SOLVED" | "TIEBREAK_RUNTIME" | "TIMEOUT" | "FORFEIT" | "DISCONNECT" | "DRAW" | "ABORTED";
export type PlayerResult = "WIN" | "LOSS" | "DRAW";

export interface MatchResultDTO {
  winnerId: string | null;
  endReason: EndReason;
  players: {
    userId: string;
    username: string;
    result: PlayerResult;
    ratingBefore: number;
    ratingAfter: number;
    rdBefore: number;
    rdAfter: number;
    tierBefore: string;
    tierAfter: string;
    solvedAt: number | null;
    largeRuntimeMs: number | null;
  }[];
}

export interface MatchStateDTO {
  matchId: string;
  status: "ACTIVE" | "FINISHED" | "ABORTED";
  startedAt: number;
  endsAt: number;
  serverNow: number;
  problem: ProblemDTO;
  me: PlayerDTO;
  opponent: PlayerDTO;
  opponentStatus: OpponentStatusDTO;
  mySubmissions: SubmissionDTO[];
  /** Code last saved on the server for this player, to restore after a reload. */
  myDraft: string | null;
  result: MatchResultDTO | null;
}

export interface SampleRunDTO {
  /** true when run on the player's own input instead of the examples. */
  custom: boolean;
  compileError: string | null;
  tests: {
    index: number;
    verdict: Verdict;
    input: string;
    expected: string;
    stdout: string;
    stderr: string;
    cpuMs: number;
    message?: string;
  }[];
}

export type AntiCheatType = "PASTE" | "TAB_HIDDEN" | "TAB_VISIBLE" | "WINDOW_BLUR" | "WINDOW_FOCUS" | "LARGE_INSERT";

export interface AntiCheatEventDTO {
  type: AntiCheatType;
  at: number; // client epoch ms
  data?: Record<string, unknown>;
}

export interface QueueStatusDTO {
  state: "idle" | "searching";
  since?: number;
  window?: number;
  playersInQueue?: number;
}

/**
 * A rematch offer after a finished match, from one player's point of view.
 * waiting: you asked, the opponent hasn't answered. offered: the opponent asked you.
 * starting: both agreed; a match:found for the new match follows. closed: see `reason`.
 */
export interface RematchStatusDTO {
  matchId: string;
  state: "waiting" | "offered" | "starting" | "closed";
  /** Epoch ms when an open offer lapses. */
  expiresAt?: number;
  reason?: "declined" | "left" | "expired" | "unavailable";
}

export type Ack<T> = (res: { ok: true; data: T } | { ok: false; error: string }) => void;

/**
 * A challenge link: one player shares it, whoever opens it can start a rated match with them.
 * Only the creator receives these.
 */
export interface ChallengeDTO {
  code: string;
  state: "open" | "closed";
  /** Epoch ms when an open link stops working. */
  expiresAt: number;
  reason?: "cancelled" | "expired" | "started";
}

/** What someone opening a challenge link sees before accepting. */
export interface ChallengeInfoDTO {
  code: string;
  from: string;
  rating: number;
  tier: string;
  expiresAt: number;
  /** True when the viewer created this challenge. */
  own: boolean;
}

export interface DailyRequest {
  day: string;
  code: string;
}

export interface ClientToServerEvents {
  "daily:run": (p: DailyRequest & { input?: string }, ack: Ack<SampleRunDTO>) => void;
  "daily:submit": (p: DailyRequest, ack: Ack<SubmissionDTO>) => void;
  "queue:join": (ack: Ack<QueueStatusDTO>) => void;
  "queue:leave": (ack: Ack<QueueStatusDTO>) => void;
  "match:join": (matchId: string, ack: Ack<MatchStateDTO>) => void;
  /** The tab navigated away from the match page without disconnecting. */
  "match:leave": (matchId: string) => void;
  "match:activity": (p: { matchId: string; typing: boolean }) => void;
  "match:draft": (p: { matchId: string; code: string }) => void;
  /** Runs the examples, or only `input` when given (custom input). */
  "match:run": (p: { matchId: string; code: string; input?: string }, ack: Ack<SampleRunDTO>) => void;
  "match:submit": (p: { matchId: string; code: string }, ack: Ack<SubmissionDTO>) => void;
  "match:forfeit": (matchId: string, ack: Ack<null>) => void;
  /** Ask for (or accept) a rematch of a finished match. */
  "match:rematch": (matchId: string, ack: Ack<RematchStatusDTO>) => void;
  /** Decline an offer, or withdraw your own. */
  "match:rematch-decline": (matchId: string) => void;
  "anticheat:events": (p: { matchId: string; events: AntiCheatEventDTO[] }) => void;
  /** Create a challenge link (replaces your previous one). */
  "challenge:create": (ack: Ack<ChallengeDTO>) => void;
  "challenge:cancel": () => void;
  /** Who sent this challenge, before accepting it. */
  "challenge:peek": (code: string, ack: Ack<ChallengeInfoDTO>) => void;
  /** Accept: starts a rated match; both players get match:found. */
  "challenge:accept": (code: string, ack: Ack<{ matchId: string }>) => void;
}

export interface ServerToClientEvents {
  "queue:status": (s: QueueStatusDTO) => void;
  "match:found": (p: { matchId: string }) => void;
  "match:opponent": (s: OpponentStatusDTO) => void;
  "match:submission": (s: SubmissionDTO) => void;
  "match:end": (r: MatchResultDTO) => void;
  "match:notice": (p: { message: string }) => void;
  "match:rematch": (s: RematchStatusDTO) => void;
  "challenge:status": (s: ChallengeDTO) => void;
  "session:replaced": () => void;
}
