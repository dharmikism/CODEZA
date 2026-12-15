import { type ProblemSpec, type Rng, reader } from "../types";

function make(rng: Rng, n: number, horizon: number, maxLen: number, maxPay: number) {
  const rows: string[] = [];
  for (let i = 0; i < n; i++) {
    const s = rng.int(0, horizon - 1);
    const e = Math.min(horizon, s + rng.int(1, maxLen));
    rows.push(`${s} ${e} ${rng.int(1, maxPay)}`);
  }
  return `${n}\n${rows.join("\n")}\n`;
}

const spec: ProblemSpec = {
  slug: "gig-planner",
  title: "Gig Planner",
  difficulty: 5,
  timeLimitMs: 3000,
  memoryLimitMb: 256,
  samples: [
    { input: "4\n1 3 5\n2 5 6\n4 6 5\n6 7 4\n", expected: "14\n" },
    { input: "3\n0 10 100\n0 5 30\n5 10 40\n", expected: "100\n" },
  ],
  generate(rng) {
    return [
      { input: "1\n0 1 7\n" },
      { input: "3\n0 5 1\n5 10 1\n10 15 1\n" },
      { input: "3\n0 4 5\n0 4 9\n0 4 2\n" },
      { input: make(rng, 25, 40, 10, 20) },
      { input: make(rng, 3000, 10000, 300, 1000) },
      { input: make(rng, 200000, 1e9, 1e7, 1e9), large: true },
      { input: make(rng, 200000, 5000, 100, 1e9), large: true },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int();
    const gigs: [number, number, number][] = [];
    for (let i = 0; i < n; i++) gigs.push([r.int(), r.int(), r.int()]);
    gigs.sort((a, b) => a[1] - b[1]);
    const best = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) {
      const [s, , p] = gigs[i];
      // Count of gigs among the first i (by end) that end at or before s.
      let lo = 0;
      let hi = i;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (gigs[mid][1] <= s) lo = mid + 1;
        else hi = mid;
      }
      best[i + 1] = Math.max(best[i], best[lo] + p);
    }
    return `${best[n]}\n`;
  },
};
export default spec;
