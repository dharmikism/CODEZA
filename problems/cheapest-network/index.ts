import { type ProblemSpec, type Rng, reader } from "../types";

/** A connected graph: a random spanning tree plus extra random edges (may repeat or loop). */
function connected(rng: Rng, n: number, extra: number, maxCost: number) {
  const edges: string[] = [];
  for (let v = 2; v <= n; v++) edges.push(`${rng.int(1, v - 1)} ${v} ${rng.int(1, maxCost)}`);
  for (let i = 0; i < extra; i++) edges.push(`${rng.int(1, n)} ${rng.int(1, n)} ${rng.int(1, maxCost)}`);
  // Shuffle so the tree edges are not listed first.
  for (let i = edges.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [edges[i], edges[j]] = [edges[j], edges[i]];
  }
  return `${n} ${edges.length}\n${edges.join("\n")}${edges.length ? "\n" : ""}`;
}

/** Two components that are never joined. */
function split(rng: Rng, n: number, m: number) {
  const half = Math.floor(n / 2);
  const edges: string[] = [];
  for (let i = 0; i < m; i++) {
    const left = rng.next() < 0.5;
    const lo = left ? 1 : half + 1;
    const hi = left ? half : n;
    edges.push(`${rng.int(lo, hi)} ${rng.int(lo, hi)} ${rng.int(1, 1e9)}`);
  }
  return `${n} ${m}\n${edges.join("\n")}\n`;
}

const spec: ProblemSpec = {
  slug: "cheapest-network",
  title: "Cheapest Network",
  difficulty: 4,
  timeLimitMs: 3000,
  memoryLimitMb: 256,
  samples: [
    { input: "4 5\n1 2 3\n2 3 1\n3 4 4\n1 4 2\n1 3 5\n", expected: "6\n" },
    { input: "3 1\n1 2 7\n", expected: "-1\n" },
  ],
  generate(rng) {
    return [
      { input: "1 0\n" },
      { input: "1 2\n1 1 5\n1 1 3\n" },
      { input: "2 3\n1 2 9\n2 1 4\n1 1 1\n" },
      { input: connected(rng, 8, 10, 20) },
      { input: split(rng, 50, 200) },
      { input: connected(rng, 2000, 5000, 1000) },
      { input: connected(rng, 100000, 100000, 1e9), large: true },
      { input: connected(rng, 100000, 100000, 3), large: true },
      { input: split(rng, 100000, 200000) },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int();
    const m = r.int();
    const edges: [number, number, number][] = [];
    for (let i = 0; i < m; i++) edges.push([r.int(), r.int(), r.int()]);
    edges.sort((a, b) => a[2] - b[2]);
    const parent = Int32Array.from({ length: n + 1 }, (_, i) => i);
    const size = new Int32Array(n + 1).fill(1);
    const find = (x: number) => {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    };
    let total = 0;
    let joined = 0;
    for (const [u, v, c] of edges) {
      let a = find(u);
      let b = find(v);
      if (a === b) continue;
      if (size[a] < size[b]) [a, b] = [b, a];
      parent[b] = a;
      size[a] += size[b];
      total += c;
      joined++;
    }
    return `${joined === n - 1 ? total : -1}\n`;
  },
};
export default spec;
