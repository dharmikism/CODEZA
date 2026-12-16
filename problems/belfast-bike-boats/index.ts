import { type ProblemSpec, ints, reader } from "../types";

const spec: ProblemSpec = {
  slug: "belfast-bike-boats",
  title: "Belfast Bike Boats",
  difficulty: 2,
  timeLimitMs: 2000,
  memoryLimitMb: 256,
  samples: [
    { input: "5 30000\n20000 12000 15000 10000 13000\n", expected: "3\n" },
    { input: "4 18000\n10000 9000 11000 12000\n", expected: "4\n" },
  ],
  generate(rng) {
    const load = (cap: number, weights: number[]) => `${weights.length} ${cap}\n${weights.join(" ")}\n`;
    return [
      { input: load(1, [1]) },
      { input: load(8, [4, 4, 4, 4, 4]) },
      { input: load(10, [6, 3, 7, 4]) },
      { input: load(10, [9, 9, 7, 5, 2, 3]) },
      { input: load(1e9, [1e9, 1, 1e9 - 1, 1e9, 2, 1e9 - 2]) },
      { input: load(15, ints(rng, 77, 1, 15)) },
      { input: load(1e9, ints(rng, 200000, 1, 1e9)), large: true },
      { input: load(100, ints(rng, 199999, 44, 59)), large: true },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int(), cap = r.int();
    const weights = r.rest().map(Number).sort((a, b) => a - b);
    // If k pairs fit, so do the 2k lightest bikes paired from opposite ends.
    const possible = (k: number) => {
      for (let i = 0; i < k; i++) {
        if (weights[i] + weights[2 * k - 1 - i] > cap) return false;
      }
      return true;
    };
    let lo = 0, hi = Math.floor(n / 2);
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (possible(mid)) lo = mid;
      else hi = mid - 1;
    }
    return `${n - lo}\n`;
  },
};
export default spec;
