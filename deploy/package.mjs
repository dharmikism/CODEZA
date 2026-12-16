// Package the current checkout, including new source files that haven't been committed.
// Keep an explicit list of source locations so local settings, dumps and caches stay out.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const roots = [
  ".dockerignore", ".env.example", ".gitattributes", ".gitignore",
  "Dockerfile", "README.md", "PROGRESS.md", "start.bat", "tsconfig.base.json",
  "package.json", "package-lock.json", "docker-compose.yml", "docker-compose.prod.yml",
  "deploy/Caddyfile", "deploy/install.sh", "deploy/package.mjs", "deploy/preview.mjs", "deploy/preview.yml",
  "runner/Dockerfile", "runner/harness.py",
];
const sources = [
  /^apps\/web\/public\/[\w-]+\.svg$/,
  /^apps\/(web|realtime)\/(src\/.+\.(tsx?|css|svg)|[\w.-]+\.(ts|json|mjs))$/,
  /^packages\/(db|shared|judge)\/(src\/.+\.ts|package\.json|tsconfig\.json)$/,
  /^packages\/db\/prisma\/(schema\.prisma|migrations\/(migration_lock\.toml|[\w-]+\/migration\.sql))$/,
  /^problems\/(package\.json|\w+\.ts|[\w-]+\/(index\.ts|problem\.md|solution\.py))$/,
  /^scripts\/(package\.json|[\w-]+\.ts)$/,
  /^docs\/[\w-]+\.md$/,
  /^\.github\/workflows\/ci\.yml$/,
];
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
  { encoding: "utf8" }).split("\0").filter((path) => roots.includes(path) || sources.some((re) => re.test(path))).sort();
for (const path of [...roots, "apps/web/public/london.svg", "apps/web/src/app/page.tsx", "apps/realtime/src/index.ts", "packages/db/prisma/schema.prisma", "problems/index.ts"]) {
  if (!files.includes(path)) throw new Error("Release is missing " + path);
}
for (const path of files) {
  if (/[\r\n\\]/.test(path) || !lstatSync(path).isFile()) throw new Error("Unexpected source path " + path);
}
if (readFileSync("deploy/install.sh", "utf8").includes("\r")) throw new Error("deploy/install.sh requires LF line endings");

const archive = "codeza.tar.gz";
const tmp = archive + ".tmp";
execFileSync("tar", ["-czf", tmp, "-T", "-"], { input: files.join("\n") + "\n" });
const entries = execFileSync("tar", ["-tzf", tmp], { encoding: "utf8" }).trim().split(/\r?\n/).sort();
if (entries.join("\n") !== files.join("\n")) throw new Error("Release archive verification failed");
const sha = createHash("sha256").update(readFileSync(tmp)).digest("hex");
renameSync(tmp, archive);
writeFileSync(archive + ".sha256", sha + "  " + archive + "\n");
console.log(`Packaged ${files.length} files in ${archive} (SHA-256 ${sha}).`);
