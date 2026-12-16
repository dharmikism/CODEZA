/**
 * Seeds the problem set from /problems.
 * For each problem: generate tests deterministically, compute expected output with the
 * TypeScript oracle, check samples against the oracle, then run the Python reference
 * solution in the sandbox. A problem is only stored if the reference passes everything.
 *
 *   npm run db:seed              # all problems
 *   npm run db:seed -- --skip-validate   # skip the sandbox run (no Docker needed)
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DockerExecutor, validateProblem } from "@codeza/judge";
import { PROBLEMS, makeRng } from "@codeza/problems";
import { prisma } from "./index";

const here = dirname(fileURLToPath(import.meta.url));
const problemsDir = join(here, "../../../problems");
const skipValidate = process.argv.includes("--skip-validate");

const STARTER = `import sys


def main():
    data = sys.stdin.read().split()
    # Your solution here. Read from stdin, print to stdout.


main()
`;

function seedOf(slug: string) {
  let h = 2166136261;
  for (const ch of slug) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

const norm = (s: string) => s.split(/\s+/).filter(Boolean).join(" ");

async function main() {
  if (process.argv.includes("--if-missing")) {
    const available = await prisma.problem.count({
      where: {
        slug: { in: PROBLEMS.map((p) => p.slug) }, source: "SEED", status: "ACCEPTED",
        testCases: { some: { isSample: false } },
      },
    });
    if (available === PROBLEMS.length) {
      console.log(`All ${available} problems are already available.`);
      await prisma.$disconnect();
      return;
    }
  }
  const executor = new DockerExecutor({ concurrency: 4 });
  let failed = 0;

  const results = await Promise.all(
    PROBLEMS.map(async (spec) => {
      const dir = join(problemsDir, spec.slug);
      const statement = readFileSync(join(dir, "problem.md"), "utf8");
      const reference = readFileSync(join(dir, "solution.py"), "utf8");

      for (const [i, s] of spec.samples.entries()) {
        const got = spec.oracle(s.input);
        if (norm(got) !== norm(s.expected)) {
          throw new Error(`${spec.slug}: sample ${i + 1} expected "${s.expected.trim()}" but oracle says "${got.trim()}"`);
        }
      }
      const hidden = spec.generate(makeRng(seedOf(spec.slug)));
      const tests = [
        ...spec.samples.map((s) => ({ input: s.input, expected: s.expected, isSample: true, isLarge: false })),
        ...hidden.map((h) => ({ input: h.input, expected: spec.oracle(h.input), isSample: false, isLarge: !!h.large })),
      ];

      let note = "not validated";
      if (!skipValidate) {
        const report = await validateProblem(executor, {
          referenceSolution: reference,
          timeLimitMs: spec.timeLimitMs,
          memoryLimitMb: spec.memoryLimitMb,
          tests: tests.map((t, i) => ({ id: String(i + 1), input: t.input, expected: t.expected })),
        });
        if (!report.ok) {
          failed++;
          return `✗ ${spec.slug}\n    ${report.problems.join("\n    ")}`;
        }
        note = `reference max ${report.maxCpuMs} ms / limit ${spec.timeLimitMs} ms`;
      }

      const data = {
        title: spec.title,
        statement,
        difficulty: spec.difficulty,
        timeLimitMs: spec.timeLimitMs,
        memoryLimitMb: spec.memoryLimitMb,
        starterCode: STARTER,
        referenceSolution: reference,
        status: "ACCEPTED" as const,
        source: "SEED" as const,
        validationLog: note,
      };
      await prisma.$transaction(async (tx) => {
        const p = await tx.problem.upsert({ where: { slug: spec.slug }, create: { slug: spec.slug, ...data }, update: data });
        await tx.testCase.deleteMany({ where: { problemId: p.id } });
        await tx.testCase.createMany({ data: tests.map((t, i) => ({ problemId: p.id, ordinal: i + 1, ...t })) });
      }, { timeout: 60_000 });
      const large = tests.filter((t) => t.isLarge).length;
      return `✓ ${spec.slug.padEnd(16)} ${String(tests.length).padStart(2)} tests (${spec.samples.length} sample, ${large} large)  ${note}`;
    }),
  );

  console.log(results.join("\n"));
  console.log(failed ? `\n${failed} problem(s) rejected.` : `\nSeeded ${PROBLEMS.length} problems.`);
  await prisma.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
