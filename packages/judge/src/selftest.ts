/** Smoke test for the sandbox: `npm run judge:selftest` (needs Docker and the runner image). */
import { DockerExecutor } from "./docker";
import type { TestVerdict } from "./types";

const ex = new DockerExecutor({ concurrency: 4 });
const tests = [
  { id: "1", input: "2 3\n", expected: "5\n" },
  { id: "2", input: "10 -4\n", expected: "6\n" },
];

const cases: { name: string; code: string; expect: TestVerdict | "COMPILE_ERROR" }[] = [
  { name: "accepted", code: "a,b=map(int,input().split())\nprint(a+b)", expect: "ACCEPTED" },
  { name: "wrong answer", code: "print(0)", expect: "WRONG_ANSWER" },
  { name: "infinite loop", code: "while True: pass", expect: "TIME_LIMIT" },
  { name: "sleep forever", code: "import time\ntime.sleep(100)", expect: "TIME_LIMIT" },
  { name: "memory hog", code: "x = bytearray(600*1024*1024)", expect: "MEMORY_LIMIT" },
  { name: "list hog", code: "x = [0] * (10**9)", expect: "MEMORY_LIMIT" },
  { name: "exception", code: "raise ValueError('boom')", expect: "RUNTIME_ERROR" },
  { name: "syntax error", code: "def f(:\n  pass", expect: "COMPILE_ERROR" },
  { name: "no network", code: "import socket\nsocket.create_connection(('1.1.1.1', 80), timeout=2)", expect: "RUNTIME_ERROR" },
  { name: "read-only fs", code: "open('/etc/x','w').write('1')", expect: "RUNTIME_ERROR" },
  { name: "fork bomb", code: "import os\nwhile True:\n  try: os.fork()\n  except OSError: pass", expect: "TIME_LIMIT" },
  { name: "output flood", code: "import sys\nwhile True: sys.stdout.write('x'*65536)", expect: "RUNTIME_ERROR" },
];

let failed = 0;
const started = Date.now();
await Promise.all(
  cases.map(async (c) => {
    const r = await ex.run({ language: "python", code: c.code, timeLimitMs: 1000, memoryLimitMb: 256, tests, stopOnFirstFailure: true, returnOutput: false });
    const got = r.internalError ? `INTERNAL(${r.internalError})` : r.compileError ? "COMPILE_ERROR" : (r.tests.find((t) => t.verdict !== "ACCEPTED")?.verdict ?? "ACCEPTED");
    const ok = got === c.expect;
    if (!ok) failed++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${c.name.padEnd(14)} expected ${c.expect.padEnd(14)} got ${got}`);
  }),
);
console.log(`\n${cases.length - failed}/${cases.length} passed in ${Date.now() - started} ms`);
process.exit(failed ? 1 : 0);
