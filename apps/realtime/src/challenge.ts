import { randomInt } from "node:crypto";
import type { ChallengeDTO } from "@codeza/shared";
import { UserError } from "./errors";

type Reason = NonNullable<ChallengeDTO["reason"]>;
type Notify = (userId: string, status: ChallengeDTO) => void;

export interface Challenge {
  code: string;
  from: string;
  expiresAt: number;
  timer: ReturnType<typeof setTimeout>;
}

/** No 0/O, 1/I/L: codes get read aloud and typed. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const newChallengeCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/**
 * Challenge links. A player creates one and shares it; whoever opens it first can start
 * a rated match with them. One open link per player (a new one replaces the old), and a
 * link lapses after `ttlMs`. In memory, like the rest of the live state.
 */
export class ChallengeBook {
  private byCode = new Map<string, Challenge>();
  private byUser = new Map<string, string>();

  constructor(
    private readonly notify: Notify,
    private readonly ttlMs = 10 * 60_000,
    private readonly now: () => number = Date.now,
    private readonly makeCode: () => string = newChallengeCode,
  ) {}

  get size() {
    return this.byCode.size;
  }

  create(from: string): ChallengeDTO {
    this.closeFor(from, "cancelled");
    let code = this.makeCode();
    while (this.byCode.has(code)) code = this.makeCode();
    const expiresAt = this.now() + this.ttlMs;
    const timer = setTimeout(() => this.close(code, "expired"), this.ttlMs);
    timer.unref?.();
    this.byCode.set(code, { code, from, expiresAt, timer });
    this.byUser.set(from, code);
    return { code, state: "open", expiresAt };
  }

  /** The open challenge behind a code, or null. Codes are case-insensitive. */
  get(code: string): Challenge | null {
    const c = this.byCode.get(normalize(code));
    if (!c) return null;
    if (this.now() >= c.expiresAt) {
      this.close(c.code, "expired");
      return null;
    }
    return c;
  }

  /** Claims a challenge for `userId`; the link stops working. */
  take(code: string, userId: string): Challenge {
    const c = this.get(code);
    if (!c) throw new UserError("This challenge has expired or was cancelled");
    if (c.from === userId) throw new UserError("This is your own challenge. Send the link to a friend.");
    this.remove(c);
    return c;
  }

  /** Closes `userId`'s open challenge, if any, and tells them why. */
  closeFor(userId: string, reason: Reason) {
    const code = this.byUser.get(userId);
    if (code) this.close(code, reason);
  }

  private close(code: string, reason: Reason) {
    const c = this.byCode.get(code);
    if (!c) return;
    this.remove(c);
    this.notify(c.from, { code, state: "closed", expiresAt: c.expiresAt, reason });
  }

  private remove(c: Challenge) {
    clearTimeout(c.timer);
    this.byCode.delete(c.code);
    if (this.byUser.get(c.from) === c.code) this.byUser.delete(c.from);
  }
}

const normalize = (code: string) => code.trim().toUpperCase();
