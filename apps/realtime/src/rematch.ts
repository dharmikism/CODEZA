import type { RematchStatusDTO } from "@codeza/shared";
import { UserError } from "./errors";

type Reason = NonNullable<RematchStatusDTO["reason"]>;
type Notify = (userId: string, status: RematchStatusDTO) => void;

interface Offer {
  matchId: string;
  players: [string, string];
  requested: Set<string>;
  expiresAt: number;
  timer: ReturnType<typeof setTimeout>;
}

export type RematchOutcome =
  | { state: "waiting"; status: RematchStatusDTO }
  | { state: "accepted"; players: [string, string] };

/**
 * Rematch offers for finished matches. A finished match stays eligible for `idleTtlMs`
 * (players are reading the result); the first request starts a `ttlMs` countdown for
 * the opponent to answer. The second player's request accepts. Declining, leaving the
 * match page, queueing again or a lapsed window closes the offer for both.
 * In memory, like the rest of the live state.
 */
export class RematchBook {
  private offers = new Map<string, Offer>();

  constructor(
    private readonly notify: Notify,
    private readonly ttlMs = 60_000,
    private readonly now: () => number = Date.now,
    private readonly idleTtlMs = 10 * 60_000,
  ) {}

  get size() {
    return this.offers.size;
  }

  /** Makes a finished match eligible for a rematch. Idempotent. */
  open(matchId: string, players: [string, string]) {
    if (this.offers.has(matchId)) return;
    const expiresAt = this.now() + this.idleTtlMs;
    this.offers.set(matchId, { matchId, players, requested: new Set(), expiresAt, timer: this.expireIn(matchId, this.idleTtlMs) });
  }

  /** Records a request. The second distinct player's request accepts and removes the offer. */
  request(matchId: string, userId: string): RematchOutcome {
    const o = this.offers.get(matchId);
    if (!o || this.now() >= o.expiresAt) {
      if (o) this.close(matchId, "expired");
      throw new UserError("The rematch window has closed");
    }
    if (!o.players.includes(userId)) throw new UserError("You did not play in this match");
    if (o.requested.size === 0) {
      // The opponent gets ttlMs to answer, counted from this first request.
      clearTimeout(o.timer);
      o.timer = this.expireIn(matchId, this.ttlMs);
      o.expiresAt = this.now() + this.ttlMs;
    }
    o.requested.add(userId);
    if (o.requested.size === 2) {
      this.remove(o);
      return { state: "accepted", players: o.players };
    }
    const other = o.players.find((p) => p !== userId)!;
    const base = { matchId, expiresAt: o.expiresAt };
    this.notify(other, { ...base, state: "offered" });
    const status: RematchStatusDTO = { ...base, state: "waiting" };
    this.notify(userId, status);
    return { state: "waiting", status };
  }

  /** What `userId` should see for this match's offer right now (e.g. after reloading the page). */
  statusFor(matchId: string, userId: string): RematchStatusDTO | null {
    const o = this.offers.get(matchId);
    if (!o || !o.players.includes(userId) || o.requested.size === 0) return null;
    return { matchId, expiresAt: o.expiresAt, state: o.requested.has(userId) ? "waiting" : "offered" };
  }

  /** Closes an offer and tells both players why. */
  close(matchId: string, reason: Reason) {
    const o = this.offers.get(matchId);
    if (!o) return;
    this.remove(o);
    for (const p of o.players) this.notify(p, { matchId, state: "closed", reason });
  }

  /** Tells both players a match is starting, or that it could not. */
  announce(matchId: string, players: [string, string], status: Omit<RematchStatusDTO, "matchId">) {
    for (const p of players) this.notify(p, { matchId, ...status });
  }

  /** A player declines or withdraws, or leaves the match page. Ignored for non-players. */
  closeBy(matchId: string, userId: string, reason: Reason) {
    if (this.offers.get(matchId)?.players.includes(userId)) this.close(matchId, reason);
  }

  /** Closes every offer involving `userId` (they queued again, or started something else). */
  closeAllFor(userId: string, reason: Reason) {
    for (const o of [...this.offers.values()]) if (o.players.includes(userId)) this.close(o.matchId, reason);
  }

  private expireIn(matchId: string, ms: number) {
    const t = setTimeout(() => this.close(matchId, "expired"), ms);
    t.unref?.();
    return t;
  }

  private remove(o: Offer) {
    clearTimeout(o.timer);
    this.offers.delete(o.matchId);
  }
}
