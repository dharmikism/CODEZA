import { type ProblemSpec, reader, ints } from "../types";

const spec: ProblemSpec = {
  slug: "calm-streak",
  title: "Calm Streak",
  difficulty: 1,
  timeLimitMs: 2000,
  memoryLimitMb: 256,
  samples: [
    { input: "6 2\n1 3 4 9 10 12\n", expected: "3\n" },
    { input: "3 0\n5 5 5\n", expected: "3\n" },
  ],
  generate(rng) {
    const walk = (n: number, step: number) => {
      const a = [rng.int(-1000, 1000)];
      for (let i = 1; i < n; i++) a.push(a[i - 1] + rng.int(-step, step));
      return a;
    };
    return [
      { input: "1 0\n42\n" },
      { input: "2 0\n1 2\n" },
      { input: "5 1000000000\n-1000000000 1000000000 0 5 -5\n" },
      { input: `20 3\n${walk(20, 5).join(" ")}\n` },
      { input: `1000 10\n${walk(1000, 12).join(" ")}\n` },
      { input: `5000 0\n${ints(rng, 5000, 0, 1).join(" ")}\n` },
      { input: `200000 50\n${walk(200000, 52).join(" ")}\n`, large: true },
      { input: `200000 1000000000\n${ints(rng, 200000, -1e9, 1e9).join(" ")}\n`, large: true },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int();
    const d = r.int();
    let prev = r.int();
    let best = 1;
    let cur = 1;
    for (let i = 1; i < n; i++) {
      const x = r.int();
      cur = Math.abs(x - prev) <= d ? cur + 1 : 1;
      best = Math.max(best, cur);
      prev = x;
    }
    return `${best}\n`;
  },
};
export default spec;
