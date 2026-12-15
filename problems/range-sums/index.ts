import { type ProblemSpec, type Rng, reader, ints } from "../types";

function make(rng: Rng, n: number, q: number, lo: number, hi: number) {
  const qs: string[] = [];
  for (let i = 0; i < q; i++) {
    const a = rng.int(1, n);
    const b = rng.int(1, n);
    qs.push(`${Math.min(a, b)} ${Math.max(a, b)}`);
  }
  return `${n} ${q}\n${ints(rng, n, lo, hi).join(" ")}\n${qs.join("\n")}\n`;
}

const spec: ProblemSpec = {
  slug: "range-sums",
  title: "Range Sums",
  difficulty: 2,
  timeLimitMs: 2000,
  memoryLimitMb: 256,
  samples: [{ input: "5 3\n1 2 3 4 5\n1 5\n2 3\n4 4\n", expected: "15\n5\n4\n" }],
  generate(rng) {
    return [
      { input: "1 1\n-7\n1 1\n" },
      { input: make(rng, 10, 10, -10, 10) },
      { input: make(rng, 1000, 1000, -1e9, 1e9) },
      { input: make(rng, 200000, 200000, -1e9, 1e9), large: true },
      { input: `200000 200000\n${Array(200000).fill(1e9).join(" ")}\n${Array(200000).fill("1 200000").join("\n")}\n`, large: true },
    ];
  },
  oracle(input) {
    // Sums reach 2·10^14: still exact in a double.
    const r = reader(input);
    const n = r.int();
    const q = r.int();
    const pre = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + r.int();
    const out: number[] = [];
    for (let i = 0; i < q; i++) {
      const l = r.int();
      const rr = r.int();
      out.push(pre[rr] - pre[l - 1]);
    }
    return out.join("\n") + "\n";
  },
};
export default spec;
