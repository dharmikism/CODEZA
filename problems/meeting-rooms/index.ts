import { type ProblemSpec, type Rng, reader } from "../types";

function make(rng: Rng, n: number, horizon: number, maxLen: number) {
  const rows: string[] = [];
  for (let i = 0; i < n; i++) {
    const s = rng.int(0, horizon - 1);
    const e = Math.min(horizon, s + rng.int(1, maxLen));
    rows.push(`${s} ${e}`);
  }
  return `${n}\n${rows.join("\n")}\n`;
}

const spec: ProblemSpec = {
  slug: "meeting-rooms",
  title: "Meeting Rooms",
  difficulty: 2,
  timeLimitMs: 2000,
  memoryLimitMb: 256,
  samples: [
    { input: "3\n0 30\n5 10\n15 20\n", expected: "2\n" },
    { input: "2\n1 5\n5 10\n", expected: "1\n" },
  ],
  generate(rng) {
    return [
      { input: "1\n0 1\n" },
      { input: "4\n1 10\n2 9\n3 8\n4 7\n" },
      { input: "3\n0 5\n5 10\n10 15\n" },
      { input: make(rng, 30, 50, 10) },
      { input: make(rng, 2000, 10000, 500) },
      { input: make(rng, 200000, 1e9, 1e6), large: true },
      { input: make(rng, 200000, 1000, 50), large: true },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int();
    const ev: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      ev.push([r.int(), 1]);
      ev.push([r.int(), -1]);
    }
    ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]); // ends (-1) before starts at the same time
    let cur = 0;
    let best = 0;
    for (const [, d] of ev) {
      cur += d;
      best = Math.max(best, cur);
    }
    return `${best}\n`;
  },
};
export default spec;
