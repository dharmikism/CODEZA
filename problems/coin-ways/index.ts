import { type ProblemSpec, type Rng, reader } from "../types";

function distinct(rng: Rng, n: number, lo: number, hi: number) {
  const s = new Set<number>();
  while (s.size < n) s.add(rng.int(lo, hi));
  return [...s];
}

const spec: ProblemSpec = {
  slug: "coin-ways",
  title: "Coin Ways",
  difficulty: 3,
  timeLimitMs: 3000,
  memoryLimitMb: 256,
  samples: [
    { input: "3 5\n1 2 5\n", expected: "4\n" },
    { input: "1 3\n2\n", expected: "0\n" },
  ],
  generate(rng) {
    const mk = (n: number, amount: number, lo: number, hi: number) => `${n} ${amount}\n${distinct(rng, n, lo, hi).join(" ")}\n`;
    return [
      { input: "1 1\n1\n" },
      { input: "2 7\n10 20\n" },
      { input: mk(4, 30, 1, 12) },
      { input: mk(10, 500, 1, 100) },
      { input: mk(20, 5000, 1, 400) },
      { input: mk(50, 20000, 1, 200), large: true },
      { input: `50 20000\n${Array.from({ length: 50 }, (_, i) => i + 1).join(" ")}\n`, large: true },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int();
    const amount = r.int();
    const MOD = 1_000_000_007;
    const dp = new Float64Array(amount + 1);
    dp[0] = 1;
    for (let i = 0; i < n; i++) {
      const c = r.int();
      for (let v = c; v <= amount; v++) dp[v] = (dp[v] + dp[v - c]) % MOD;
    }
    return `${dp[amount]}\n`;
  },
};
export default spec;
