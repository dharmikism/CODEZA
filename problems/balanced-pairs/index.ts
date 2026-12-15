import { type ProblemSpec, reader, ints } from "../types";

const spec: ProblemSpec = {
  slug: "balanced-pairs",
  title: "Balanced Pairs",
  difficulty: 1,
  timeLimitMs: 2000,
  memoryLimitMb: 256,
  samples: [
    { input: "5 6\n1 5 3 3 7\n", expected: "2\n" },
    { input: "4 2\n1 1 1 1\n", expected: "6\n" },
  ],
  generate(rng) {
    const mk = (n: number, lo: number, hi: number, k: number) => `${n} ${k}\n${ints(rng, n, lo, hi).join(" ")}\n`;
    return [
      { input: "1 10\n5\n" },
      { input: "2 0\n-7 7\n" },
      { input: mk(10, -5, 5, 0) },
      { input: mk(50, 1, 20, 21) },
      { input: mk(1000, -1000, 1000, rng.int(-50, 50)) },
      { input: mk(5000, -1e9, 1e9, 0) },
      { input: mk(200000, 1, 1000, 1001), large: true },
      { input: mk(200000, -1e9, 1e9, rng.int(-1e9, 1e9)), large: true },
      { input: `200000 2000000000\n${Array(200000).fill(1e9).join(" ")}\n`, large: true },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int();
    const k = r.int();
    const seen = new Map<number, number>();
    let ans = 0;
    for (let i = 0; i < n; i++) {
      const x = r.int();
      ans += seen.get(k - x) ?? 0;
      seen.set(x, (seen.get(x) ?? 0) + 1);
    }
    return `${ans}\n`;
  },
};
export default spec;
