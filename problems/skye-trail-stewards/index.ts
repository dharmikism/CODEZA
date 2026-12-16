import { type ProblemSpec, ints, reader } from "../types";

const MOD = 1_000_000_007n;
type Savings = { amount: number; ways: bigint };

function best(a: Savings, b: Savings): Savings {
  if (a.amount === b.amount) return { amount: a.amount, ways: (a.ways + b.ways) % MOD };
  return a.amount > b.amount ? a : b;
}

function combine(a: Savings, b: Savings): Savings {
  return { amount: a.amount + b.amount, ways: (a.ways * b.ways) % MOD };
}

const spec: ProblemSpec = {
  slug: "skye-trail-stewards",
  title: "Skye Trail Stewards",
  difficulty: 5,
  timeLimitMs: 3000,
  memoryLimitMb: 256,
  samples: [
    { input: "3\n2 3 1\n1 2\n2 3\n", expected: "3 2\n" },
    { input: "4\n0 1 1 0\n1 2\n3 4\n3 2\n", expected: "1 4\n" },
  ],
  generate(rng) {
    const tree = (costs: number[], parent: (i: number) => number) => {
      const edges = Array.from({ length: costs.length - 1 }, (_, i) => {
        const u = i + 2, v = parent(u);
        return rng.next() < 0.5 ? `${u} ${v}` : `${v} ${u}`;
      });
      for (let i = edges.length - 1; i > 0; i--) {
        const j = rng.int(0, i);
        [edges[i], edges[j]] = [edges[j], edges[i]];
      }
      return `${costs.length}\n${costs.join(" ")}\n${edges.join("\n")}\n`;
    };
    const randomParent = (i: number) => rng.int(1, i - 1);
    return [
      { input: "1\n0\n" },
      { input: "1\n1000000000\n" },
      { input: "2\n5 5\n2 1\n" },
      { input: tree([8, 1, 2, 4], () => 1) },
      { input: tree([6, 1, 2, 3], () => 1) },
      { input: tree(Array(1000).fill(0), () => 1) },
      { input: tree(ints(rng, 33, 0, 6), randomParent) },
      { input: tree(ints(rng, 2500, 0, 1), (i) => Math.floor(i / 2)) },
      { input: tree(Array(100000).fill(1e9), (i) => i - 1), large: true },
      { input: tree(ints(rng, 100000, 0, 4), randomParent), large: true },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int();
    // Maximise savings by leaving an independent set of junctions unstaffed.
    const unstaffed = Array.from({ length: n }, () => ({ amount: r.int(), ways: 1n }));
    const staffed = Array.from({ length: n }, () => ({ amount: 0, ways: 1n }));
    const fullCost = unstaffed.reduce((total, s) => total + s.amount, 0);
    const neighbours = Array.from({ length: n }, () => new Set<number>());
    for (let i = 1; i < n; i++) {
      const u = r.int() - 1, v = r.int() - 1;
      neighbours[u].add(v);
      neighbours[v].add(u);
    }
    // Peel leaves one at a time, folding each leaf's choices into its neighbour.
    const leaves: number[] = [];
    for (let i = 0; i < n; i++) if (neighbours[i].size <= 1) leaves.push(i);
    while (leaves.length > 1) {
      const u = leaves.pop()!;
      const [v] = neighbours[u];
      staffed[v] = combine(staffed[v], best(staffed[u], unstaffed[u]));
      unstaffed[v] = combine(unstaffed[v], staffed[u]);
      neighbours[v].delete(u);
      if (neighbours[v].size === 1) leaves.push(v);
    }
    const root = leaves[0];
    const saved = best(staffed[root], unstaffed[root]);
    return `${fullCost - saved.amount} ${saved.ways}\n`;
  },
};
export default spec;
