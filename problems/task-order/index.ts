import { type ProblemSpec, type Rng, reader } from "../types";

/** Rules consistent with a hidden random order, so a valid order always exists. */
function acyclic(rng: Rng, n: number, m: number) {
  const rank = Array.from({ length: n }, (_, i) => i + 1);
  for (let i = n - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [rank[i], rank[j]] = [rank[j], rank[i]];
  }
  const rows: string[] = [];
  for (let i = 0; i < m && n > 1; i++) {
    let x = rng.int(0, n - 1);
    let y = rng.int(0, n - 1);
    if (x === y) y = (y + 1) % n;
    if (x > y) [x, y] = [y, x];
    rows.push(`${rank[x]} ${rank[y]}`);
  }
  return `${n} ${rows.length}\n${rows.join("\n")}${rows.length ? "\n" : ""}`;
}

/** Like acyclic, plus one rule that closes a cycle. */
function cyclic(rng: Rng, n: number, m: number) {
  const base = acyclic(rng, n, m).trimEnd().split("\n");
  const [a, b] = base[1].split(" ");
  base.push(`${b} ${a}`);
  base[0] = `${n} ${base.length - 1}`;
  return `${base.join("\n")}\n`;
}

class MinHeap {
  private h: number[] = [];
  get size() {
    return this.h.length;
  }
  push(x: number) {
    const h = this.h;
    h.push(x);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (h[p] <= x) break;
      h[i] = h[p];
      i = p;
    }
    h[i] = x;
  }
  pop(): number {
    const h = this.h;
    const top = h[0];
    const last = h.pop()!;
    if (h.length > 0) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= h.length) break;
        const c = l + 1 < h.length && h[l + 1] < h[l] ? l + 1 : l;
        if (h[c] >= last) break;
        h[i] = h[c];
        i = c;
      }
      h[i] = last;
    }
    return top;
  }
}

const spec: ProblemSpec = {
  slug: "task-order",
  title: "Task Order",
  difficulty: 5,
  timeLimitMs: 3000,
  memoryLimitMb: 256,
  samples: [
    { input: "5 4\n3 1\n3 2\n4 2\n5 1\n", expected: "3 4 2 5 1\n" },
    { input: "3 3\n1 2\n2 3\n3 1\n", expected: "IMPOSSIBLE\n" },
  ],
  generate(rng) {
    return [
      { input: "1 0\n" },
      { input: "1 1\n1 1\n" },
      { input: "4 0\n" },
      { input: "4 3\n4 3\n3 2\n2 1\n" },
      { input: "3 4\n2 1\n2 1\n3 1\n2 3\n" },
      { input: acyclic(rng, 10, 12) },
      { input: cyclic(rng, 10, 12) },
      { input: acyclic(rng, 2000, 6000) },
      { input: acyclic(rng, 200000, 200000), large: true },
      { input: acyclic(rng, 200000, 50000), large: true },
      { input: cyclic(rng, 200000, 199999) },
    ];
  },
  oracle(input) {
    const r = reader(input);
    const n = r.int();
    const m = r.int();
    const head = new Int32Array(n + 1).fill(-1);
    const next = new Int32Array(m);
    const to = new Int32Array(m);
    const indeg = new Int32Array(n + 1);
    for (let i = 0; i < m; i++) {
      const a = r.int();
      const b = r.int();
      to[i] = b;
      next[i] = head[a];
      head[a] = i;
      indeg[b]++;
    }
    const heap = new MinHeap();
    for (let v = 1; v <= n; v++) if (indeg[v] === 0) heap.push(v);
    const order: number[] = [];
    while (heap.size > 0) {
      const v = heap.pop();
      order.push(v);
      for (let e = head[v]; e !== -1; e = next[e]) if (--indeg[to[e]] === 0) heap.push(to[e]);
    }
    return order.length < n ? "IMPOSSIBLE\n" : `${order.join(" ")}\n`;
  },
};
export default spec;
