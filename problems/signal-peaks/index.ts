import { type ProblemSpec, ints, reader } from "../types";

const line = (a: number[]) => `${a.length}\n${a.join(" ")}\n`;

const spec: ProblemSpec = {
  slug: "signal-peaks",
  title: "Signal Peaks",
  difficulty: 1,
  timeLimitMs: 2000,
  memoryLimitMb: 256,
  samples: [
    { input: "6\n5 1 4 4 2 3\n", expected: "2\n" },
    { input: "1\n7\n", expected: "1\n" },
  ],
  generate(rng) {
    return [
      { input: "2\n3 3\n" },
      { input: "2\n1 2\n" },
      { input: "3\n-5 -1 -5\n" },
      { input: line(ints(rng, 20, 0, 3)) },
      { input: line(ints(rng, 1000, -1e9, 1e9)) },
      { input: line(Array.from({ length: 200000 }, (_, i) => i)), large: true },
      { input: line(ints(rng, 200000, 0, 2)), large: true },
      { input: line(ints(rng, 200000, -1e9, 1e9)) },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int();
    const a = Array.from({ length: n }, () => r.int());
    let peaks = 0;
    for (let i = 0; i < n; i++) {
      const left = i === 0 || a[i] > a[i - 1];
      const right = i === n - 1 || a[i] > a[i + 1];
      if (left && right) peaks++;
    }
    return `${peaks}\n`;
  },
};
export default spec;
