import { config } from "dotenv";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
config({ path: join(root, ".env"), quiet: true } as Parameters<typeof config>[0]);

function num(name: string, fallback: number) {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

const DEV_SECRET = "dev-only-change-me-to-a-long-random-string";
if (!process.env.JWT_SECRET) {
  if (process.env.NODE_ENV === "production") throw new Error("JWT_SECRET must be set in production");
  console.warn("[realtime] JWT_SECRET is not set; using the development secret");
} else if (process.env.JWT_SECRET === DEV_SECRET && process.env.NODE_ENV === "production" && process.env.ALLOW_DEV_SECRET !== "true") {
  throw new Error("JWT_SECRET is the public development default. Set a long random value in production.");
}

export const env = {
  port: num("REALTIME_PORT", 4000),
  webOrigin: (process.env.WEB_ORIGIN ?? "http://localhost:3000").split(",").map((s) => s.trim()),
  jwtSecret: process.env.JWT_SECRET ?? DEV_SECRET,
  matchDurationMs: num("MATCH_DURATION_SEC", 900) * 1000,
  reconnectGraceMs: num("RECONNECT_GRACE_SEC", 30) * 1000,
  rematchWindowMs: num("REMATCH_WINDOW_SEC", 60) * 1000,
  challengeTtlMs: num("CHALLENGE_TTL_MIN", 10) * 60_000,
};
