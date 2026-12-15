import { type ProblemSpec, type Rng, reader } from "../types";

function randomGraph(rng: Rng, n: number, m: number, maxW: number, connected: boolean) {
  const edges: string[] = [];
  if (connected) {
    for (let v = 2; v <= n; v++) edges.push(`${rng.int(1, v - 1)} ${v} ${rng.int(1, maxW)}`);
  }
  while (edges.length < m) edges.push(`${rng.int(1, n)} ${rng.int(1, n)} ${rng.int(1, maxW)}`);
  // Shuffle so the spanning tree is not first.
  for (let i = edges.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [edges[i], edges[j]] = [edges[j], edges[i]];
  }
  return `${n} ${edges.length}\n${edges.join("\n")}${edges.length ? "\n" : ""}`;
}

/** Binary min-heap keyed on distance. */
class Heap {
  private d: number[] = [];
  private v: number[] = [];
  get size() {
    return this.d.length;
  }
  push(dist: number, node: number) {
    const d = this.d, v = this.v;
    let i = d.length;
    d.push(dist);
    v.push(node);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (d[p] <= d[i]) break;
      [d[p], d[i]] = [d[i], d[p]];
      [v[p], v[i]] = [v[i], v[p]];
      i = p;
    }
  }
  pop(): [number, number] {
    const d = this.d, v = this.v;
    const top: [number, number] = [d[0], v[0]];
    const ld = d.pop()!, lv = v.pop()!;
    if (d.length) {
      d[0] = ld;
      v[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let s = i;
        if (l < d.length && d[l] < d[s]) s = l;
        if (r < d.length && d[r] < d[s]) s = r;
        if (s === i) break;
        [d[s], d[i]] = [d[i], d[s]];
        [v[s], v[i]] = [v[i], v[s]];
        i = s;
      }
    }
    return top;
  }
}

const spec: ProblemSpec = {
  slug: "shortest-route",
  title: "Shortest Route",
  difficulty: 3,
  timeLimitMs: 3000,
  memoryLimitMb: 256,
  samples: [
    { input: "4 4\n1 2 5\n2 4 5\n1 3 2\n3 4 10\n", expected: "10\n" },
    { input: "3 1\n1 2 7\n", expected: "-1\n" },
  ],
  generate(rng) {
    const line = (n: number) => {
      const e: string[] = [];
      for (let v = 1; v < n; v++) e.push(`${v} ${v + 1} 1000000000`);
      return `${n} ${e.length}\n${e.join("\n")}\n`;
    };
    return [
      { input: "2 0\n" },
      { input: "2 1\n1 2 1000000000\n" },
      { input: "3 3\n1 1 5\n1 2 4\n2 3 4\n" },
      { input: randomGraph(rng, 10, 15, 20, true) },
      { input: randomGraph(rng, 1000, 3000, 1000, true) },
      { input: randomGraph(rng, 2000, 1500, 100, false) },
      { input: randomGraph(rng, 100000, 200000, 1e9, true), large: true },
      { input: line(100000), large: true },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int();
    const m = r.int();
    const adj: [number, number][][] = Array.from({ length: n + 1 }, () => []);
    for (let i = 0; i < m; i++) {
      const u = r.int(), v = r.int(), w = r.int();
      adj[u].push([v, w]);
      adj[v].push([u, w]);
    }
    const dist = new Float64Array(n + 1).fill(Infinity);
    dist[1] = 0;
    const h = new Heap();
    h.push(0, 1);
    while (h.size) {
      const [d, u] = h.pop();
      if (d > dist[u]) continue;
      for (const [v, w] of adj[u]) {
        if (d + w < dist[v]) {
          dist[v] = d + w;
          h.push(dist[v], v);
        }
      }
    }
    return `${dist[n] === Infinity ? -1 : dist[n]}\n`;
  },
};
export default spec;
