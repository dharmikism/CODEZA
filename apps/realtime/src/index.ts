import { env } from "./env";
import { createServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { prisma } from "@codeza/db";
import { effectiveRd, tierOf, type Ack, type ClientToServerEvents, type ServerToClientEvents } from "@codeza/shared";
import { verifySocketToken, type SocketUser } from "./auth";
import { Matchmaker } from "./matchmaking";
import { MatchManager } from "./matches";
import { RematchBook } from "./rematch";
import { ChallengeBook } from "./challenge";
import type { QueueEntry } from "./matchmaking";
import { createExecutor, DockerExecutor } from "@codeza/judge";
import { DailyPractice } from "./daily";
import { UserError } from "./errors";

interface SocketData {
  user: SocketUser;
  /** Match ids this socket is currently viewing. */
  matches: Set<string>;
  antiCheatBatches: number[];
}

type IO = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type ClientSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

const httpServer = createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, queue: matchmaker.size, activeMatches: matches.activeCount }));
    return;
  }
  res.writeHead(404).end();
});

const io: IO = new Server(httpServer, {
  cors: { origin: env.webOrigin, credentials: true },
  maxHttpBufferSize: 256 * 1024,
});

const userRoom = (id: string) => `user:${id}`;

// Both modes share the same bounded judge queue.
const executor = createExecutor();
const matches = new MatchManager((userId, event, ...args) => {
  io.to(userRoom(userId)).emit(event, ...args);
}, executor);
const daily = new DailyPractice(executor, (userId) => matches.activeMatchOf(userId) !== null);

const rematches = new RematchBook((userId, status) => io.to(userRoom(userId)).emit("match:rematch", status), env.rematchWindowMs);
matches.onEnded = (matchId, players) => rematches.open(matchId, players);

/** A player's queue/match entry: current rating, with RD grown by time away since the last rated match. */
function entryFor(u: { id: string; username: string; rating: number; rd: number; volatility: number; lastRatedAt: Date | null }): QueueEntry {
  return { userId: u.id, username: u.username, rating: u.rating, rd: effectiveRd(u), volatility: u.volatility, joinedAt: Date.now() };
}

const challenges = new ChallengeBook((userId, status) => io.to(userRoom(userId)).emit("challenge:status", status), env.challengeTtlMs);

/** Every way into a match (queue, rematch, challenge) goes through here. Emits match:found to both. */
async function startMatch(a: QueueEntry, b: QueueEntry) {
  const matchId = await matches.create(a, b);
  for (const p of [a, b]) challenges.closeFor(p.userId, "started");
  return matchId;
}

const matchmaker = new Matchmaker(
  async (a, b) => {
    await startMatch(a, b);
  },
  (userId, status) => io.to(userRoom(userId)).emit("queue:status", status),
);

/** Wraps an ack handler so thrown errors become `{ ok: false, error }`. */
function handle<T>(ack: Ack<T> | undefined, fn: () => Promise<T> | T) {
  const reply: Ack<T> = typeof ack === "function" ? ack : () => {};
  Promise.resolve()
    .then(fn)
    .then((data) => reply({ ok: true, data }))
    .catch((err) => {
      if (!(err instanceof UserError)) console.error("[socket] handler error", err);
      reply({ ok: false, error: err instanceof UserError ? err.message : "Something went wrong" });
    });
}

io.use(async (socket, next) => {
  const user = await verifySocketToken(socket.handshake.auth?.token);
  if (!user) return next(new Error("unauthorized"));
  socket.data.user = user;
  socket.data.matches = new Set();
  socket.data.antiCheatBatches = [];
  next();
});

io.on("connection", (socket: ClientSocket) => {
  const user = socket.data.user;
  void socket.join(userRoom(user.id));

  const active = matches.activeMatchOf(user.id);
  if (active) socket.emit("match:found", { matchId: active });

  socket.on("queue:join", (ack) =>
    handle(ack, async () => {
      if (matchmaker.isPairing(user.id)) throw new UserError("Your match is starting…");
      const current = matches.activeMatchOf(user.id);
      if (current) {
        socket.emit("match:found", { matchId: current });
        throw new UserError("You are already in a match");
      }
      const u = await prisma.user.findUnique({ where: { id: user.id } });
      if (!u) throw new UserError("Account not found");
      rematches.closeAllFor(user.id, "left"); // queueing for someone new withdraws any rematch offer
      return matchmaker.join(entryFor(u));
    }),
  );

  socket.on("queue:leave", (ack) =>
    handle(ack, () => {
      matchmaker.leave(user.id);
      io.to(userRoom(user.id)).emit("queue:status", { state: "idle" });
      return { state: "idle" as const };
    }),
  );

  socket.on("match:join", (matchId, ack) =>
    handle(ack, async () => {
      if (typeof matchId !== "string") throw new UserError("Bad match id");
      const state = await matches.join(user.id, matchId);
      // The socket may have disconnected while we were loading; attaching now would leave
      // the player marked online forever (the disconnect handler already ran).
      if (socket.connected && !socket.data.matches.has(matchId)) {
        socket.data.matches.add(matchId);
        matches.attach(user.id, matchId);
      }
      const offer = rematches.statusFor(matchId, user.id);
      if (offer) queueMicrotask(() => socket.emit("match:rematch", offer)); // after the ack, so the page has its state
      return state;
    }),
  );

  socket.on("match:leave", (matchId) => {
    if (typeof matchId === "string" && socket.data.matches.delete(matchId)) {
      matches.detach(user.id, matchId);
      rematches.closeBy(matchId, user.id, "left");
    }
  });

  socket.on("match:rematch", (matchId, ack) =>
    handle(ack, async () => {
      if (typeof matchId !== "string") throw new UserError("Bad match id");
      if (matches.activeMatchOf(user.id)) throw new UserError("You are already in a match");
      if (matchmaker.isPairing(user.id)) throw new UserError("Your match is starting…");
      const outcome = rematches.request(matchId, user.id);
      if (outcome.state === "waiting") return outcome.status;

      // Both agreed: start a normal rated match between the same two players.
      const players = outcome.players;
      const unavailable = () => {
        rematches.announce(matchId, players, { state: "closed", reason: "unavailable" });
        return new UserError("Your opponent is no longer available");
      };
      if (players.some((id) => matches.activeMatchOf(id) || matchmaker.isPairing(id))) throw unavailable();
      for (const id of players) matchmaker.leave(id);
      const users = await prisma.user.findMany({ where: { id: { in: players } } });
      if (users.length !== 2) throw unavailable();
      try {
        await startMatch(entryFor(users[0]), entryFor(users[1]));
      } catch (e) {
        console.error("[rematch] could not start", e);
        throw unavailable();
      }
      for (const id of players) io.to(userRoom(id)).emit("queue:status", { state: "idle" });
      const starting = { matchId, state: "starting" as const };
      rematches.announce(matchId, players, { state: "starting" });
      return starting;
    }),
  );

  socket.on("match:rematch-decline", (matchId) => {
    if (typeof matchId === "string") rematches.closeBy(matchId, user.id, "declined");
  });

  socket.on("challenge:create", (ack) =>
    handle(ack, () => {
      if (matches.activeMatchOf(user.id)) throw new UserError("You are already in a match");
      return challenges.create(user.id);
    }),
  );

  socket.on("challenge:cancel", () => challenges.closeFor(user.id, "cancelled"));

  socket.on("challenge:peek", (code, ack) =>
    handle(ack, async () => {
      const c = typeof code === "string" ? challenges.get(code) : null;
      if (!c) throw new UserError("This challenge has expired or was cancelled");
      const from = await prisma.user.findUnique({ where: { id: c.from } });
      if (!from) throw new UserError("This challenge has expired or was cancelled");
      return {
        code: c.code,
        from: from.username,
        rating: Math.round(from.rating),
        tier: tierOf(from.rating, effectiveRd(from)),
        expiresAt: c.expiresAt,
        own: c.from === user.id,
      };
    }),
  );

  socket.on("challenge:accept", (code, ack) =>
    handle(ack, async () => {
      if (typeof code !== "string") throw new UserError("Bad challenge code");
      if (matches.activeMatchOf(user.id)) throw new UserError("You are already in a match");
      if (matchmaker.isPairing(user.id)) throw new UserError("Your match is starting…");
      const c = challenges.get(code);
      if (c && c.from !== user.id && (matches.activeMatchOf(c.from) || matchmaker.isPairing(c.from))) {
        challenges.closeFor(c.from, "started");
        throw new UserError("They just started another match");
      }
      const { from } = challenges.take(code, user.id);
      const players = [from, user.id];
      for (const id of players) {
        matchmaker.leave(id);
        rematches.closeAllFor(id, "left");
      }
      const users = await prisma.user.findMany({ where: { id: { in: players } } });
      if (users.length !== 2) throw new UserError("This challenge has expired or was cancelled");
      let matchId: string;
      try {
        matchId = await startMatch(entryFor(users[0]), entryFor(users[1]));
      } catch (e) {
        console.error("[challenge] could not start", e);
        throw new UserError("Could not start the match. Ask for a new link.");
      }
      for (const id of players) io.to(userRoom(id)).emit("queue:status", { state: "idle" });
      return { matchId };
    }),
  );

  socket.on("match:activity", (p) => {
    if (p && typeof p.matchId === "string") matches.activity(user.id, p.matchId, !!p.typing);
  });

  socket.on("match:draft", (p) => {
    if (p && typeof p.matchId === "string") matches.draft(user.id, p.matchId, p.code);
  });

  socket.on("match:run", (p, ack) => handle(ack, () => matches.runSamples(user.id, String(p?.matchId), p?.code, p?.input)));

  socket.on("match:submit", (p, ack) => handle(ack, () => matches.submit(user.id, String(p?.matchId), p?.code)));

  socket.on("daily:run", (p, ack) => handle(ack, () => daily.run(user.id, p)));
  socket.on("daily:submit", (p, ack) => handle(ack, () => daily.submit(user.id, p)));

  socket.on("match:forfeit", (matchId, ack) =>
    handle(ack, async () => {
      await matches.forfeit(user.id, String(matchId));
      return null;
    }),
  );

  socket.on("anticheat:events", (p) => {
    // The client batches every 3 s (plus a final flush on leave); allow bursts, drop floods.
    const now = Date.now();
    const recent = socket.data.antiCheatBatches.filter((t) => now - t < 10_000);
    if (recent.length >= 10) return;
    recent.push(now);
    socket.data.antiCheatBatches = recent;
    if (p && typeof p.matchId === "string") {
      matches.recordAntiCheat(user.id, p.matchId, p.events).catch((e) => console.error("[anticheat]", e));
    }
  });

  socket.on("disconnect", async () => {
    for (const matchId of socket.data.matches) matches.detach(user.id, matchId);
    socket.data.matches.clear();
    // Leave the queue only when the user has no other open tabs.
    const remaining = await io.in(userRoom(user.id)).fetchSockets();
    if (remaining.length === 0) {
      matchmaker.leave(user.id);
      rematches.closeAllFor(user.id, "left");
      challenges.closeFor(user.id, "cancelled");
    }
  });
});

async function main() {
  // REALTIME_RECOVER=0 lets a second instance (e.g. the edge-case test server) share the database
  // without aborting matches that belong to the main server.
  if (process.env.REALTIME_RECOVER !== "0") await matches.recoverOnStartup();
  if (process.env.JUDGE_EXECUTOR !== "judge0") {
    const problem = await new DockerExecutor().preflight();
    if (problem && process.env.NODE_ENV === "production") throw new Error(problem);
    if (problem) console.warn(`\n[judge] ⚠  ${problem}\n`);
    else console.log("[judge] sandbox image found");
  }
  matchmaker.start();
  httpServer.listen(env.port, () => {
    console.log(`[realtime] listening on :${env.port} (web origin ${env.webOrigin.join(", ")})`);
  });
}

function shutdown() {
  matchmaker.stop();
  io.close();
  void prisma.$disconnect().finally(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
