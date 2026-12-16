import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const settings = ".env.preview";
const origin = "http://localhost:3100";
const stop = process.argv[2] === "stop";
if (!existsSync(settings)) {
  if (stop) process.exit(0);
  writeFileSync(settings, [
    "DOMAIN=localhost",
    "JWT_SECRET=" + randomBytes(48).toString("hex"),
    "POSTGRES_PASSWORD=" + randomBytes(24).toString("hex"),
    "RUNNER_IMAGE=codeza-runner:preview",
    "JUDGE_CONCURRENCY=2",
    "",
  ].join("\n"), { mode: 0o600, flag: "wx" });
}

// Always use preview settings, even if the shell has production credentials.
const env = { ...process.env };
for (const name of ["DOMAIN", "JWT_SECRET", "POSTGRES_PASSWORD", "COMPOSE_PROFILES"]) delete env[name];
function compose(...args) {
  execFileSync("docker", [
    "compose", "-p", "codeza-preview", "--env-file", settings,
    "-f", "docker-compose.prod.yml", "-f", "deploy/preview.yml", ...args,
  ], { stdio: "inherit", env });
}
if (stop) {
  compose("stop");
} else {
  compose("config", "--quiet");
  compose("build");
  compose("up", "-d");
  let ready = false;
  for (let i = 0; i < 30 && !ready; i++) {
    try {
      const get = async (path) => fetch(origin + path, { signal: AbortSignal.timeout(3000) });
      const health = await get("/api/health");
      const socket = await get("/socket.io/?EIO=4&transport=polling");
      ready = health.ok && (await health.json()).ok && socket.ok && (await socket.text()).includes('"sid"');
    } catch { /* Caddy may still be starting. */ }
    if (!ready) await wait(1000);
  }
  if (!ready) {
    compose("logs", "--tail", "30", "caddy", "web", "realtime");
    throw new Error("Preview readiness checks failed");
  }
  console.log("Codeza is running at " + origin + ". Stop with npm run preview:stop.");
}
