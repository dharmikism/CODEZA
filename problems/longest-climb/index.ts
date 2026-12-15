import { type ProblemSpec, reader, ints } from "../types";

const spec: ProblemSpec = {
  slug: "longest-climb",
  title: "Longest Climb",
  difficulty: 4,
  timeLimitMs: 3000,
  memoryLimitMb: 256,
  samples: [
    { input: "8\n3 1 4 1 5 9 2 6\n", expected: "4\n" },
    { input: "5\n5 5 5 5 5\n", expected: "1\n" },
  ],
  generate(rng) {
    const mk = (a: number[]) => `${a.length}\n${a.join(" ")}\n`;
    return [
      { input: "1\n-3\n" },
      { input: "4\n1 2 3 4\n" },
      { input: "4\n4 3 2 1\n" },
      { input: mk(ints(rng, 15, 0, 10)) },
      { input: mk(ints(rng, 2000, -1e9, 1e9)) },
      { input: mk(ints(rng, 200000, -1e9, 1e9)), large: true },
      { input: mk(Array.from({ length: 200000 }, (_, i) => i - 100000)), large: true },
      { input: mk(Array.from({ length: 200000 }, (_, i) => (i % 1000) * 1000 + Math.floor(i / 1000))), large: true },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int();
    const tails: number[] = [];
    for (let i = 0; i < n; i++) {
      const x = r.int();
      let lo = 0, hi = tails.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (tails[mid] < x) lo = mid + 1;
        else hi = mid;
      }
      tails[lo] = x;
    }
    return `${tails.length}\n`;
  },
};
export default spec;
