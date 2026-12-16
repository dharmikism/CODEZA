import { type ProblemSpec, ints, reader } from "../types";

const spec: ProblemSpec = {
  slug: "cornwall-coast-walks",
  title: "Cornwall Coast Walks",
  difficulty: 3,
  timeLimitMs: 2000,
  memoryLimitMb: 256,
  samples: [
    { input: "5 6\n2 3 1 4 2\n01001\n", expected: "6\n" },
    { input: "3 4\n1 5 2\n010\n", expected: "0\n" },
  ],
  generate(rng) {
    const path = (n: number, budget: number, chance: number) => {
      const views = Array.from({ length: n }, () => rng.next() < chance ? "1" : "0");
      return `${n} ${budget}\n${ints(rng, n, 1, 1000).join(" ")}\n${views.join("")}\n`;
    };
    return [
      { input: "1 1\n1\n1\n" },
      { input: "1 1\n2\n1\n" },
      { input: "5 100\n1 3 4 3 1\n00000\n" },
      { input: "5 4\n2 1 1 2 1\n01110\n" },
      { input: "6 5\n1 5 1 1 1 2\n100001\n" },
      { input: path(30, 1500, 0.25) },
      { input: path(2000, 330, 0.8) },
      { input: path(200000, 52000, 0.01), large: true },
      { input: path(200000, 1e9, 1), large: true },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int(), budget = r.int();
    const prefix = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + r.int();
    const views = r.str();
    let count = 0, nextView = n;
    // For each start, find the first end over budget by binary search.
    for (let start = n - 1; start >= 0; start--) {
      if (views[start] === "1") nextView = start;
      let lo = start, hi = n;
      while (lo < hi) {
        const end = (lo + hi) >> 1;
        if (prefix[end + 1] - prefix[start] <= budget) lo = end + 1;
        else hi = end;
      }
      count += Math.max(0, lo - nextView);
    }
    return `${count}\n`;
  },
};
export default spec;
