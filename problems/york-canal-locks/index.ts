import { type ProblemSpec, ints, reader } from "../types";

const spec: ProblemSpec = {
  slug: "york-canal-locks",
  title: "York Canal Locks",
  difficulty: 3,
  timeLimitMs: 3000,
  memoryLimitMb: 256,
  samples: [
    { input: "6 3\n3 8 2 5 7 4\n", expected: "11\n" },
    { input: "3 2\n6 9 5\n", expected: "14\n" },
  ],
  generate(rng) {
    const canal = (k: number, times: number[]) => `${times.length} ${k}\n${times.join(" ")}\n`;
    return [
      { input: canal(1, [1]) },
      { input: canal(1, [1e9, 1e9, 1e9, 1e9]) },
      { input: canal(5, [1, 1, 100, 1, 1]) },
      { input: canal(3, [1, 9, 5, 2, 1, 1, 7, 2, 2]) },
      { input: canal(2, [3, 3, 3, 3, 3]) },
      { input: canal(5, ints(rng, 29, 1, 20)) },
      { input: canal(1500, ints(rng, 2000, 1, 1e9)) },
      { input: canal(77, ints(rng, 100000, 1, 1e9)), large: true },
      { input: canal(4097, ints(rng, 100000, 1, 1000)), large: true },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int(), k = r.int();
    const prefix = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + r.int();

    // Work back from the last lock, jumping to the earliest start for each crew.
    const possible = (limit: number) => {
      let end = n;
      for (let crew = 0; crew < k && end > 0; crew++) {
        let lo = 0, hi = end;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (prefix[end] - prefix[mid] <= limit) hi = mid;
          else lo = mid + 1;
        }
        if (lo === end) return false;
        end = lo;
      }
      return end === 0;
    };
    let lo = Math.ceil(prefix[n] / k), hi = prefix[n];
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (possible(mid)) hi = mid;
      else lo = mid + 1;
    }
    return `${lo}\n`;
  },
};
export default spec;
