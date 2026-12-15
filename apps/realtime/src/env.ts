import { config } from "dotenv";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
config({ path: join(root, ".env"), quiet: true } as Parameters<typeof config>[0]);

function num(name: string, fallback: number) {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

export const env = {
  port: num("REALTIME_PORT", 4000),
  webOrigin: (process.env.WEB_ORIGIN ?? "http://localhost:3000").split(",").map((s) => s.trim()),
  jwtSecret: process.env.JWT_SECRET ?? "dev-only-change-me-to-a-long-random-string",
  matchDurationMs: num("MATCH_DURATION_SEC", 900) * 1000,
  reconnectGraceMs: num("RECONNECT_GRACE_SEC", 30) * 1000,
};
