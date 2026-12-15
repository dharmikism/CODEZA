/** Helpers shared by the end-to-end scripts. */
import { config } from "dotenv";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
config({ path: join(dirname(fileURLToPath(import.meta.url)), "../.env"), quiet: true } as never);

import { SignJWT } from "jose";
import { io, type Socket } from "socket.io-client";
import { prisma } from "@codeza/db";
import type { ClientToServerEvents, ServerToClientEvents } from "@codeza/shared";

export type BotSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
export { prisma };

const key = () => new TextEncoder().encode(process.env.JWT_SECRET!);

export function check(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`✗ ${msg}`);
  console.log(`✓ ${msg}`);
}

/** Bot accounts use this email domain so they can be removed afterwards. */
export const BOT_DOMAIN = "@bots.codeza.local";

export async function bot(name: string) {
  return prisma.user.upsert({
    where: { username: name },
    create: { username: name, email: `${name}${BOT_DOMAIN}`, passwordHash: "!" },
    update: { rating: 1500, rd: 350, volatility: 0.06, wins: 0, losses: 0, draws: 0 },
  });
}

export async function cleanupBots() {
  const bots = await prisma.user.findMany({ where: { email: { endsWith: BOT_DOMAIN } }, select: { id: true } });
  const ids = bots.map((b) => b.id);
  if (!ids.length) return;
  await prisma.match.deleteMany({ where: { players: { some: { userId: { in: ids } } } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
}

export async function connect(url: string, u: { id: string; username: string }): Promise<BotSocket> {
  const token = await new SignJWT({ username: u.username })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(u.id)
    .setIssuer("codeza-web")
    .setAudience("codeza-realtime")
    .setExpirationTime("5m")
    .sign(key());
  const s: BotSocket = io(url, { auth: { token }, transports: ["websocket"], reconnection: false, forceNew: true });
  await new Promise<void>((res, rej) => {
    s.once("connect", () => res());
    s.once("connect_error", (e) => rej(e));
  });
  return s;
}

type Ack<T> = (r: { ok: boolean; data?: T; error?: string }) => void;

export const call = <T>(fn: (ack: Ack<T>) => void) =>
  new Promise<T>((res, rej) => fn((r) => (r.ok ? res(r.data as T) : rej(new Error(r.error)))));

export const once = <T>(s: BotSocket, ev: keyof ServerToClientEvents, pred: (x: T) => boolean = () => true, ms = 60_000) =>
  new Promise<T>((res, rej) => {
    const t = setTimeout(() => rej(new Error(`timeout waiting for ${ev}`)), ms);
    const h = (x: T) => {
      if (!pred(x)) return;
      clearTimeout(t);
      s.off(ev, h as never);
      res(x);
    };
    s.on(ev, h as never);
  });

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
