import { GAME, type QueueStatusDTO } from "@codeza/shared";

export interface QueueEntry {
  userId: string;
  username: string;
  rating: number;
  rd: number;
  volatility: number;
  joinedAt: number;
}

/** The rating gap a player accepts after waiting `waitedMs`. */
export function windowFor(waitedMs: number): number {
  return GAME.queueInitialWindow + GAME.queueWindowGrowth * Math.floor(waitedMs / GAME.queueWindowGrowthEveryMs);
}

/**
 * Pairs players greedily, longest-waiting first. Two players match when their rating gap
 * fits inside *both* of their (growing) windows; among candidates the closest rating wins.
 */
export function findPairs(entries: QueueEntry[], now: number): [QueueEntry, QueueEntry][] {
  const waiting = [...entries].sort((a, b) => a.joinedAt - b.joinedAt);
  const taken = new Set<string>();
  const pairs: [QueueEntry, QueueEntry][] = [];
  for (const a of waiting) {
    if (taken.has(a.userId)) continue;
    let best: QueueEntry | null = null;
    let bestGap = Infinity;
    for (const b of waiting) {
      if (b.userId === a.userId || taken.has(b.userId)) continue;
      const gap = Math.abs(a.rating - b.rating);
      if (gap <= Math.min(windowFor(now - a.joinedAt), windowFor(now - b.joinedAt)) && gap < bestGap) {
        best = b;
        bestGap = gap;
      }
    }
    if (best) {
      taken.add(a.userId);
      taken.add(best.userId);
      pairs.push([a, best]);
    }
  }
  return pairs;
}

export class Matchmaker {
  private queue = new Map<string, QueueEntry>();
  /** Users whose match is being created right now (out of the queue, not yet in a match). */
  private pairing = new Set<string>();
  /** Users who left while their match was being created: don't requeue them on failure. */
  private leftWhilePairing = new Set<string>();
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly onPair: (a: QueueEntry, b: QueueEntry) => Promise<void>,
    private readonly onStatus: (userId: string, s: QueueStatusDTO) => void,
  ) {}

  start() {
    this.timer = setInterval(() => void this.tick(), 1000);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
  }

  has(userId: string) {
    return this.queue.has(userId);
  }

  isPairing(userId: string) {
    return this.pairing.has(userId);
  }

  get size() {
    return this.queue.size;
  }

  join(e: QueueEntry): QueueStatusDTO {
    const existing = this.queue.get(e.userId);
    if (!existing) this.queue.set(e.userId, e);
    return this.statusOf(existing ?? e, Date.now());
  }

  leave(userId: string) {
    this.queue.delete(userId);
    if (this.pairing.has(userId)) this.leftWhilePairing.add(userId);
  }

  statusOf(e: QueueEntry, now: number): QueueStatusDTO {
    return { state: "searching", since: e.joinedAt, window: windowFor(now - e.joinedAt), playersInQueue: this.queue.size };
  }

  private ticking = false;
  private async tick() {
    if (this.ticking) return;
    this.ticking = true;
    try {
      const now = Date.now();
      for (const [a, b] of findPairs([...this.queue.values()], now)) {
        // An earlier pair's database work may have given either player time to
        // cancel, rejoin, disconnect, or accept a challenge in another tab.
        if (this.queue.get(a.userId) !== a || this.queue.get(b.userId) !== b) continue;
        this.queue.delete(a.userId);
        this.queue.delete(b.userId);
        this.pairing.add(a.userId);
        this.pairing.add(b.userId);
        try {
          await this.onPair(a, b);
        } catch (err) {
          console.error("[matchmaking] failed to create match", err);
          // Put them back so they are not stranded, unless they left meanwhile.
          for (const e of [a, b]) if (!this.leftWhilePairing.has(e.userId)) this.queue.set(e.userId, e);
        } finally {
          for (const e of [a, b]) {
            this.pairing.delete(e.userId);
            this.leftWhilePairing.delete(e.userId);
          }
        }
      }
      for (const e of this.queue.values()) this.onStatus(e.userId, this.statusOf(e, now));
    } finally {
      this.ticking = false;
    }
  }
}
